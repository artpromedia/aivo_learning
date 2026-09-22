// @vitest-environment jsdom
/**
 * D03 §1 — multi-child messaging (A03/A04).
 *
 * The screen used to fetch `listConversations()` unfiltered and render it under
 * "Stay connected with <selected child>'s care team", then send with no
 * destination intent at all — so a reply typed for one child could be persisted
 * into another child's thread and reported as sent. Every test here drives the
 * REAL component with the transport mocked, because the states that matter
 * (pending, wrong destination, ended access, stale) are readable only from what
 * comms-svc actually answered.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../../messages/en.json";
import type { Conversation, ConversationAccess, ConversationParticipant, Learner, Message } from "@/lib/contracts/types";
import { formatDateTime } from "@/lib/time";

/** Long-translation pseudo-locale (D01): every string is stretched ~3× (German/Finnish-length labels). */
const LONG = { on: false };
const stretch = (s: string) => (LONG.on ? `${s} ${s.replace(/\s+/g, "-")} ${s}` : s);
/** The active next-intl locale (`useLocale`), swapped per test to prove the cutoff instant follows it. */
const LOCALE = { value: "en" };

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
    useLocale: () => LOCALE.value,
    useTranslations: (ns?: string) => {
      const fn = (key: string, vals?: Record<string, unknown>) => {
        const full = ns ? `${ns}.${key}` : key;
        const raw = lookup(full);
        if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
        return stretch(raw).replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
      };
      return fn;
    },
  };
});

const listConversations = vi.fn();
const listThread = vi.fn();
const sendMessage = vi.fn();

vi.mock("@/lib/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api")>("@/lib/api");
  return {
    ...actual,
    listConversations: (...a: unknown[]) => listConversations(...a),
    listThread: (...a: unknown[]) => listThread(...a),
    sendMessage: (...a: unknown[]) => sendMessage(...a),
  };
});

const MIA = { id: "learner-mia", firstName: "Mia", lastName: "Chen" } as Learner;
const THEO = { id: "learner-theo", firstName: "Theo", lastName: "Chen" } as Learner;

/** The provider's value, swapped between renders to drive a child switch. */
let learnerCtx: { status: string; learners: Learner[]; activeLearner?: Learner } = {
  status: "success",
  learners: [MIA, THEO],
  activeLearner: MIA,
};
vi.mock("../ParentLearnerContext", () => ({
  useParentLearners: () => learnerCtx,
}));

import { MessagesView } from "./MessagesView";

const convo = (
  id: string,
  name: string,
  learnerId: string | null,
  participants: ConversationParticipant[] = [],
): Conversation => ({
  id,
  name,
  initials: name.slice(0, 2).toUpperCase(),
  avatarColor: "#6366f1",
  preview: "See you Thursday",
  lastAt: "2026-09-21T14:05:00.000Z",
  unread: 0,
  archived: false,
  learnerId,
  participants,
});

/**
 * Mia's thread as the wire names its members: the reader (`self`), a teacher,
 * a therapist, and a member outside the thread's tenant whom comms-svc could
 * not name (null, not invented).
 */
const MIA_PARTICIPANTS: ConversationParticipant[] = [
  { id: "u-parent", displayName: "Pat Chen", role: "parent", self: true },
  { id: "u-rivera", displayName: "Ms. Rivera", role: "teacher", self: false },
  { id: "u-okafor", displayName: "Dr. Okafor", role: "therapist", self: false },
  { id: "u-elsewhere", displayName: null, role: null, self: false },
];
const MIA_THREADS = [convo("t-mia", "Ms. Rivera", MIA.id, MIA_PARTICIPANTS)];
const THEO_THREADS = [convo("t-theo", "Mr. Lane", THEO.id)];
const GENERAL = convo("t-office", "Front office", null);
const HOUSEHOLD = [...MIA_THREADS, ...THEO_THREADS, GENERAL];

const HISTORY: Message[] = [
  {
    id: "m-1",
    conversationId: "t-mia",
    authorId: "u-rivera",
    mine: false,
    body: "Mia read aloud for ten minutes today.",
    sentAt: "2026-09-21T13:00:00.000Z",
  },
];
const PERSISTED: Message = {
  id: "m-2",
  conversationId: "t-mia",
  authorId: "u-parent",
  mine: true,
  body: "Thank you!",
  sentAt: "2026-09-21T14:10:00.000Z",
};

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  vi.clearAllMocks();
  LONG.on = false;
  LOCALE.value = "en";
  // jsdom has no layout, so the transcript's scroll-to-bottom is a no-op here.
  Element.prototype.scrollIntoView = vi.fn();
  learnerCtx = { status: "success", learners: [MIA, THEO], activeLearner: MIA };
  listConversations.mockImplementation((learnerId?: string) =>
    Promise.resolve({
      status: "success",
      data:
        learnerId === MIA.id ? MIA_THREADS : learnerId === THEO.id ? THEO_THREADS : HOUSEHOLD,
    }),
  );
  listThread.mockResolvedValue({ status: "success", data: { messages: HISTORY, access: null } });
  sendMessage.mockResolvedValue({ status: "success", data: PERSISTED });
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
    root!.render(React.createElement(MessagesView));
  });
  await settle();
}

/** Re-render in place so the component re-reads the mocked learner context. */
async function rerender() {
  await act(async () => {
    root!.render(React.createElement(MessagesView));
  });
  await settle();
}

async function settle() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
    for (let i = 0; i < 12; i += 1) await Promise.resolve();
  });
}

const M = enMessages.parent.messages;
const text = () => document.body.textContent ?? "";
const buttons = () => [...document.body.querySelectorAll("button")] as HTMLButtonElement[];
const byText = (label: string) =>
  buttons().find((b) => (b.textContent ?? "").trim() === label) ?? null;
// The field's name is stretched too under the long-translation pseudo-locale.
const composer = () =>
  document.body.querySelector(`input[aria-label="${stretch(M.composer)}"]`) as HTMLInputElement | null;
const persisted = () => [...document.body.querySelectorAll('[data-message-state="persisted"]')];
const pendingBubble = () => document.body.querySelector('[data-message-state="pending"]');
/**
 * Elements whose WHOLE text is the "about <child>" caption — the thread
 * header and the composer context row. Matched exactly, because the mismatch
 * banner's prose ("isn't about Mia") contains the same words.
 */
const aboutLabels = (child: string) =>
  [...document.body.querySelectorAll("*")].filter(
    (el) => (el.textContent ?? "").trim() === M.about.replace("{child}", child),
  );

function type(el: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!;
  act(() => {
    setter.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

/** Type a draft and press Send, flushing whatever the response settles into. */
async function compose(body: string) {
  type(composer()!, body);
  await act(async () => {
    byText(M.send)!.click();
  });
}

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

/** The 409 body comms-svc returns, as the transport hands it to callers. */
const MISMATCH = {
  status: "error",
  error: {
    code: "SVC_409",
    message: "learner_mismatch",
    ref: "AIVO-SVC-409",
    details: { error: "learner_mismatch", threadLearnerId: THEO.id },
  },
};
/**
 * 403 naming NONE of comms-svc's access reasons — the pre-D03 body, a role
 * header refusal, a gateway. Says nothing about the reader's access, so it
 * is never rendered as an access state (D01 fix-1 / verifier F2).
 */
const FORBIDDEN = {
  status: "error",
  error: { code: "SVC_403", message: "Forbidden", ref: "AIVO-SVC-403", details: { error: "Forbidden" } },
};
/** comms-svc's active-role refusal (`routes/messages.ts`): `403 { error: "Forbidden role", code: "FORBIDDEN_ROLE" }`. */
const FORBIDDEN_ROLE = {
  status: "error",
  error: {
    code: "SVC_403",
    message: "Forbidden role",
    ref: "AIVO-SVC-403",
    details: { error: "Forbidden role", code: "FORBIDDEN_ROLE" },
  },
};
/** 403 — comms-svc proved from the caller's rows that the relationship was ended by a person. */
const REVOKED = {
  status: "error",
  error: { code: "SVC_403", message: "access_revoked", ref: "AIVO-SVC-403", details: { error: "access_revoked" } },
};
/** 403 — the relationship ran out. */
const EXPIRED = {
  status: "error",
  error: { code: "SVC_403", message: "access_expired", ref: "AIVO-SVC-403", details: { error: "access_expired" } },
};
/** 403 — never a member of the thread at all. */
const NOT_PARTICIPANT = {
  status: "error",
  error: { code: "SVC_403", message: "not_participant", ref: "AIVO-SVC-403", details: { error: "not_participant" } },
};
/** 404 — understood and refused; sending the identical request again cannot fix it. */
const NOT_FOUND = {
  status: "error",
  error: {
    code: "SVC_404",
    message: "thread_not_found",
    ref: "AIVO-SVC-404",
    details: { error: "thread_not_found" },
  },
};

describe("MessagesView — truthful inbox scope (D03 §1)", () => {
  it("REGRESSION: the child scope fetches with the active learner id, not the whole inbox", async () => {
    await render();
    expect(listConversations).toHaveBeenCalledWith(MIA.id);
    // The named-child subtitle sits above a list that is only that child's.
    expect(text()).toContain(M.subtitle.replace("{learner}", "Mia"));
    expect(text()).toContain("Ms. Rivera");
    expect(text()).not.toContain("Mr. Lane");
  });

  it("the household scope fetches unfiltered and labels EVERY row with its child", async () => {
    await render();
    act(() => byText(M.scope.household)!.click());
    await settle();

    // No learnerId — the server-side filter is off, so the list is everyone's.
    expect(listConversations).toHaveBeenLastCalledWith();
    // …and the selected-child subtitle is gone with it.
    expect(text()).not.toContain(M.subtitle.replace("{learner}", "Mia"));
    expect(text()).toContain(M.scope.householdSubtitle);

    expect(text()).toContain(M.about.replace("{child}", "Mia"));
    expect(text()).toContain(M.about.replace("{child}", "Theo"));
    // A thread comms-svc recorded no learner for is household/general — it is
    // never attributed to whichever child happens to be selected.
    expect(text()).toContain(M.scope.generalThread);
  });

  it("switching back to the child scope re-narrows the fetch", async () => {
    await render();
    act(() => byText(M.scope.household)!.click());
    await settle();
    act(() => byText(M.scope.child)!.click());
    await settle();
    expect(listConversations).toHaveBeenLastCalledWith(MIA.id);
    expect(text()).not.toContain("Mr. Lane");
  });
});

describe("MessagesView — destination intent", () => {
  it("send passes forLearnerId = the THREAD's learner", async () => {
    await render();
    await compose("Thank you!");
    await settle();
    expect(sendMessage).toHaveBeenCalledWith("t-mia", "Thank you!", MIA.id);
  });

  it("a thread with no learner sends no destination intent", async () => {
    await render();
    act(() => byText(M.scope.household)!.click());
    await settle();
    // Pick the household/general thread out of the list.
    const row = buttons().find((b) => (b.textContent ?? "").includes("Front office"))!;
    act(() => row.click());
    await settle();

    await compose("Is the office open Friday?");
    await settle();
    expect(sendMessage).toHaveBeenCalledWith("t-office", "Is the office open Friday?", undefined);
  });

  it("REGRESSION: a 409 learner_mismatch appends nothing, keeps the draft and says why", async () => {
    sendMessage.mockResolvedValueOnce(MISMATCH);
    await render();
    const before = persisted().length;
    const fetches = listConversations.mock.calls.length;

    await compose("Thank you!");
    await settle();

    // Nothing was persisted, so nothing is on screen as if it had been.
    expect(persisted()).toHaveLength(before);
    expect(pendingBubble()).toBeNull();
    // The banner names the child the message was composed for.
    expect(text()).toContain(M.states.mismatchTitle);
    expect(text()).toContain(M.states.mismatchBody.replace("{child}", "Mia"));
    // The words are back where they were typed…
    expect(composer()!.value).toBe("Thank you!");
    // …and the list the client believed is re-read rather than trusted.
    expect(listConversations.mock.calls.length).toBeGreaterThan(fetches);
  });

  it("REGRESSION: the 409's own re-read cannot take the banner or the draft away", async () => {
    // A 409 proves this client's copy of the thread's learner is stale, so the
    // child-scoped re-read it triggers legitimately stops returning the thread.
    // The explanation and the unsent words must outlive that read.
    let reads = 0;
    listConversations.mockImplementation(() => {
      reads += 1;
      return Promise.resolve({ status: "success", data: reads === 1 ? MIA_THREADS : [] });
    });
    sendMessage.mockResolvedValueOnce(MISMATCH);
    await render();
    await compose("Thank you!");
    await settle();

    expect(reads).toBeGreaterThan(1);
    expect(text()).toContain(M.states.mismatchTitle);
    expect(text()).toContain(M.states.mismatchBody.replace("{child}", "Mia"));
    expect(composer()).toBeTruthy();
    expect(composer()!.value).toBe("Thank you!");
    // History the parent was reading is still there…
    expect(text()).toContain("Mia read aloud for ten minutes today.");
    // …but the pane stops asserting the child the server just refuted.
    expect(text()).toContain(M.scope.unlistedThread);
    expect(aboutLabels("Mia")).toHaveLength(0);
  });

  it("REGRESSION: the mismatch banner names the child composed FOR, not the thread's new one", async () => {
    // Same staleness, seen from the household scope: the thread survives the
    // re-read, carrying the learner it is REALLY about. Re-deriving the name
    // there would make the banner assert the opposite of the refusal.
    const moved = { ...MIA_THREADS[0], learnerId: THEO.id };
    let householdReads = 0;
    listConversations.mockImplementation((learnerId?: string) => {
      if (learnerId) {
        return Promise.resolve({
          status: "success",
          data: learnerId === MIA.id ? MIA_THREADS : THEO_THREADS,
        });
      }
      householdReads += 1;
      return Promise.resolve({
        status: "success",
        data: householdReads === 1 ? HOUSEHOLD : [moved, ...THEO_THREADS, GENERAL],
      });
    });
    await render();
    act(() => byText(M.scope.household)!.click());
    await settle();

    sendMessage.mockResolvedValueOnce(MISMATCH);
    await compose("Thank you!");
    await settle();

    // The re-read landed and the thread now reads as Theo's…
    expect(householdReads).toBeGreaterThan(1);
    expect(aboutLabels("Theo").length).toBeGreaterThan(0);
    expect(aboutLabels("Mia")).toHaveLength(0);
    // …and the refusal still names the child the parent wrote to.
    expect(text()).toContain(M.states.mismatchBody.replace("{child}", "Mia"));
    expect(text()).not.toContain(M.states.mismatchBody.replace("{child}", "Theo"));
    expect(composer()!.value).toBe("Thank you!");
  });

  it("REGRESSION: a 403 that names NO access reason is a plain 'not sent' — never an expired (or any access) claim, composer left live, history readable", async () => {
    sendMessage.mockResolvedValueOnce(FORBIDDEN);
    await render();
    const reads = listConversations.mock.calls.length;
    await compose("Thank you!");
    await settle();

    // Nothing about the reader's ACCESS was said, so nothing is claimed.
    for (const k of ["expiredTitle", "expiredBody", "revokedTitle", "pausedTitle", "pendingTitle", "notPermittedTitle"] as const) {
      expect(text()).not.toContain(M.states[k]);
    }
    // A refusal repeating cannot fix: "not sent", neutral body, Refresh, no Retry.
    expect(text()).toContain(M.states.failedTitle);
    expect(text()).toContain(M.states.rejectedBody);
    expect(byText(M.states.refresh)).toBeTruthy();
    expect(byText(M.states.retry)).toBeNull();
    // The composer stays live with the words in it; nothing was rendered as sent.
    expect(composer()!.disabled).toBe(false);
    expect(composer()!.value).toBe("Thank you!");
    expect(composer()!.getAttribute("aria-describedby")).toBeNull();
    expect(pendingBubble()).toBeNull();
    expect(persisted()).toHaveLength(1);
    expect(text()).toContain("Mia read aloud for ten minutes today.");
    // No access fact was proved, so the list is not re-read for one.
    expect(listConversations.mock.calls.length).toBe(reads);
  });
});

describe("MessagesView — send states from the real response", () => {
  it("REGRESSION: the bubble is pending until the server answers, never sent-on-click", async () => {
    const d = deferred<unknown>();
    sendMessage.mockReturnValueOnce(d.promise);
    await render();
    await compose("Thank you!");

    // In flight: the words are visible as PENDING, and the transcript has not
    // grown by a message nobody has stored yet.
    const bubble = pendingBubble();
    expect(bubble).toBeTruthy();
    expect(bubble!.textContent).toContain("Thank you!");
    expect(bubble!.textContent).toContain(M.states.pending);
    expect(persisted()).toHaveLength(1);
    expect(byText(M.send)!.disabled).toBe(true);

    await act(async () => {
      d.resolve({ status: "success", data: PERSISTED });
    });
    await settle();

    // Only the persisted message the service returned becomes a sent bubble.
    expect(pendingBubble()).toBeNull();
    expect(persisted()).toHaveLength(2);
    expect(composer()!.value).toBe("");
  });

  it("REGRESSION: a transport failure keeps the draft, and Retry re-sends the SAME text", async () => {
    sendMessage.mockRejectedValueOnce(new Error("network down"));
    await render();
    await compose("Thank you!");
    await settle();

    expect(text()).toContain(M.states.failedTitle);
    expect(text()).toContain(M.states.failedBody);
    expect(persisted()).toHaveLength(1);
    // Not just a toast: the draft is still in the composer, which has focus.
    expect(composer()!.value).toBe("Thank you!");
    expect(document.activeElement).toBe(composer());
    // The raw exception text never reaches the reader.
    expect(text()).not.toContain("network down");

    const retry = byText(M.states.retry);
    expect(retry).toBeTruthy();
    act(() => retry!.click());
    await settle();

    expect(sendMessage).toHaveBeenCalledTimes(2);
    expect(sendMessage).toHaveBeenLastCalledWith("t-mia", "Thank you!", MIA.id);
    expect(text()).not.toContain(M.states.failedTitle);
    expect(persisted()).toHaveLength(2);
  });

  it("REGRESSION: the words in flight are visible even when the transcript failed to load", async () => {
    listThread.mockResolvedValue({
      status: "error",
      error: { code: "SVC_503", message: "comms request failed", ref: "AIVO-SVC-503" },
    });
    const d = deferred<unknown>();
    sendMessage.mockReturnValueOnce(d.promise);
    await render();
    // The history read failed, so the transcript shows its own error…
    expect(text()).toContain(M.errorTitle);

    await compose("Thank you!");
    // …but the composer is live, so the words it took cannot simply vanish
    // between the click and the response.
    const bubble = pendingBubble();
    expect(bubble).toBeTruthy();
    expect(bubble!.textContent).toContain("Thank you!");
    expect(bubble!.textContent).toContain(M.states.pending);

    await act(async () => {
      d.resolve({ status: "success", data: PERSISTED });
    });
    await settle();

    // A failed history read does not erase the message comms-svc persisted.
    expect(pendingBubble()).toBeNull();
    expect(persisted()).toHaveLength(1);
    expect(persisted()[0].textContent).toContain("Thank you!");
  });

  it("REGRESSION: a refusal repeating cannot fix offers Refresh — and never promises a retry", async () => {
    sendMessage.mockResolvedValueOnce(NOT_FOUND);
    await render();
    await compose("Thank you!");
    await settle();

    expect(text()).toContain(M.states.failedTitle);
    expect(text()).toContain(M.states.rejectedBody);
    // The copy follows the action offered: no Retry button, no "retry when ready".
    expect(text()).not.toContain(M.states.failedBody);
    expect(byText(M.states.retry)).toBeNull();
    expect(byText(M.states.refresh)).toBeTruthy();
    expect(composer()!.value).toBe("Thank you!");
    expect(persisted()).toHaveLength(1);
  });

  it("a failed re-read after a send degrades to stale, not to a blank transcript", async () => {
    await render();
    // The send succeeds; the refresh that follows it does not.
    listThread.mockResolvedValue({
      status: "error",
      error: { code: "SVC_503", message: "comms request failed", ref: "AIVO-SVC-503" },
    });
    await compose("Thank you!");
    await settle();

    expect(text()).toContain(M.states.staleTitle);
    expect(text()).toContain(M.states.staleBody);
    expect(byText(M.states.refresh)).toBeTruthy();
    // What is on screen is real, just possibly older than the server's copy.
    expect(text()).toContain("Mia read aloud for ten minutes today.");
    expect(text()).not.toContain(M.errorTitle);
  });
});

describe("MessagesView — per-thread draft ownership (A04)", () => {
  it("REGRESSION: a child switch clears the draft and refetches for the new child", async () => {
    await render();
    type(composer()!, "half a thought about Mia");
    expect(composer()!.value).toBe("half a thought about Mia");

    learnerCtx = { status: "success", learners: [MIA, THEO], activeLearner: THEO };
    await rerender();

    expect(listConversations).toHaveBeenLastCalledWith(THEO.id);
    expect(text()).toContain("Mr. Lane");
    expect(text()).not.toContain("Ms. Rivera");
    // Nothing composed for Mia survives into Theo's thread.
    expect(composer()!.value).toBe("");
    expect(text()).not.toContain("half a thought about Mia");
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it("a scope switch resets the draft too — the list it belonged to is gone", async () => {
    await render();
    type(composer()!, "draft for the child list");
    act(() => byText(M.scope.household)!.click());
    await settle();
    expect(composer()!.value).toBe("");
  });

  it("after a switch the keyboard lands on the conversation list", async () => {
    await render();
    act(() => byText(M.scope.household)!.click());
    await settle();
    expect((document.activeElement as HTMLElement | null)?.getAttribute("aria-label")).toBe(
      M.scope.listLabel,
    );
  });

  it("REGRESSION: an ordinary load does not move focus while the learner resolves", async () => {
    // ParentLearnerProvider resolves its list client-side, so the active
    // learner is undefined on the first render and an id on the next. That is
    // a page load, not a switch, and it must not pull the keyboard off the
    // top of the document.
    learnerCtx = { status: "loading", learners: [], activeLearner: undefined };
    await render();
    learnerCtx = { status: "success", learners: [MIA, THEO], activeLearner: MIA };
    await rerender();

    expect(listConversations).toHaveBeenLastCalledWith(MIA.id);
    expect(document.activeElement).toBe(document.body);

    // A switch the parent actually makes still moves it to the list.
    act(() => byText(M.scope.household)!.click());
    await settle();
    expect((document.activeElement as HTMLElement | null)?.getAttribute("aria-label")).toBe(
      M.scope.listLabel,
    );
  });
});

/** The context row directly above the composer's input box. */
const composerContextRow = () => composer()!.parentElement!.previousElementSibling as HTMLElement;
const withLine = (list: string) => M.participants.list.replace("{list}", list);
const entry = (name: string, role: keyof typeof M.participants.roles) =>
  M.participants.entry.replace("{name}", name).replace("{role}", M.participants.roles[role]);

describe("MessagesView — participants and ended access (D03 §1 / A03-A04)", () => {
  it("names the thread's OTHER members on the line above the composer, from the wire", async () => {
    await render();
    const expected = withLine(`${entry("Ms. Rivera", "teacher")} · ${entry("Dr. Okafor", "therapist")}`);
    expect(composerContextRow().textContent).toContain(expected);
    // The same row still says which child the thread is about.
    expect(composerContextRow().textContent).toContain(M.about.replace("{child}", "Mia"));
    // The reader is not listed as someone they are talking to…
    expect(text()).not.toContain("Pat Chen");
    // …and the member comms-svc could not name is not shown as an id.
    expect(text()).not.toContain("u-elsewhere");
    expect(composerContextRow().querySelector('[role="group"]')?.getAttribute("aria-label")).toBe(
      M.participants.participantsLabel,
    );
  });

  it("renders no participant line when the wire names nobody", async () => {
    await render();
    act(() => byText(M.scope.household)!.click());
    await settle();
    const row = buttons().find((b) => (b.textContent ?? "").includes("Front office"))!;
    act(() => row.click());
    await settle();
    // No "With:" prefix is invented for a thread whose members have no names.
    expect(composerContextRow().textContent).not.toContain(M.participants.list.split("{list}")[0]);
    expect(composerContextRow().textContent).toContain(M.scope.generalThread);
  });

  it("REGRESSION: a 403 access_revoked renders the revoked banner — composer disabled, history readable", async () => {
    sendMessage.mockResolvedValueOnce(REVOKED);
    await render();
    await compose("Thank you!");
    await settle();

    expect(text()).toContain(M.states.revokedTitle);
    expect(text()).toContain(M.states.revokedBody);
    // A revocation is not described as an expiry.
    expect(text()).not.toContain(M.states.expiredTitle);
    expect(text()).not.toContain(M.states.expiredBody);
    expect(composer()!.disabled).toBe(true);
    expect(byText(M.send)!.disabled).toBe(true);
    // The disabled composer points at the banner that explains it.
    const bannerId = composer()!.getAttribute("aria-describedby");
    expect(bannerId).toBeTruthy();
    expect(document.getElementById(bannerId!)?.textContent).toContain(M.states.revokedTitle);
    // History stays readable, nothing was appended, and the words are kept.
    expect(text()).toContain("Mia read aloud for ten minutes today.");
    expect(persisted()).toHaveLength(1);
    expect(pendingBubble()).toBeNull();
    expect(composer()!.value).toBe("Thank you!");
    // The members are still named while the parent reads.
    expect(composerContextRow().textContent).toContain(entry("Ms. Rivera", "teacher"));
  });

  it("a 403 access_expired keeps the expired banner", async () => {
    sendMessage.mockResolvedValueOnce(EXPIRED);
    await render();
    await compose("Thank you!");
    await settle();

    expect(text()).toContain(M.states.expiredTitle);
    expect(text()).toContain(M.states.expiredBody);
    expect(text()).not.toContain(M.states.revokedTitle);
    expect(composer()!.disabled).toBe(true);
    expect(persisted()).toHaveLength(1);
  });

  it("a 403 not_participant reads as ended access, never as a revocation", async () => {
    sendMessage.mockResolvedValueOnce(NOT_PARTICIPANT);
    await render();
    await compose("Thank you!");
    await settle();

    expect(text()).toContain(M.states.expiredTitle);
    expect(text()).not.toContain(M.states.revokedTitle);
    expect(composer()!.disabled).toBe(true);
  });
});

/* ------------------------------------------------------------------------ */
/* D01 §2 — access & draft safety, from the C02 wire                          */
/* ------------------------------------------------------------------------ */

/** The `access` object comms-svc puts on every thread-scoped response (C02). */
const access = (
  state: ConversationAccess["state"],
  reason: string | null,
  extra: Partial<ConversationAccess> = {},
): ConversationAccess => ({ state, reason, endedAt: null, visibleThrough: null, historyWithheld: false, ...extra });

const CUTOFF = "2026-09-20T09:30:00.000Z";
/** A recorded end: the seat's own `revoked_at`, immutable, with the frozen history bounded by it. */
const ROW_REVOKED = access("ended", "access_revoked", { endedAt: CUTOFF, visibleThrough: CUTOFF });
const ROW_EXPIRED = access("ended", "access_expired", { endedAt: CUTOFF, visibleThrough: CUTOFF });
/** No relationship row at all: refused and re-evaluated on every request, never recorded — and no cutoff, so the history is withheld. */
const ROW_ABSENT = access("ended", "access_absent", { historyWithheld: true });
const ROW_SUSPENDED = access("suspended", "access_suspended", { visibleThrough: CUTOFF });
const ROW_PENDING = access("pending", "access_pending", { visibleThrough: CUTOFF });
const ROW_CURRENT = access("current", null);

const withAccess = (a: ConversationAccess): Conversation => ({ ...MIA_THREADS[0], access: a });

/** 403 bodies comms-svc answers a send with — each names the reason it proved. */
const refusal403 = (error: string) => ({
  status: "error",
  error: { code: "SVC_403", message: error, ref: "AIVO-SVC-403", details: { error } },
});

const banner = () => {
  const id = composer()!.getAttribute("aria-describedby");
  return id ? document.getElementById(id) : null;
};
// The title is the bold DIV; the bold SPAN before it is the aria-hidden glyph.
const bannerTitle = () => banner()?.querySelector("div.font-extrabold") as HTMLElement | null;
const bannerBody = () => banner()?.querySelector("p") as HTMLElement | null;
const rowAccess = () => document.body.querySelector("[data-row-access]") as HTMLElement | null;

async function pressEnter() {
  await act(async () => {
    composer()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  });
  await settle();
}

describe("MessagesView — access states from the thread row (D01 §2 / C02)", () => {
  it("REGRESSION: a row that says access_revoked opens with the composer closed, the revoked banner and the frozen history — before any send", async () => {
    listConversations.mockResolvedValue({ status: "success", data: [withAccess(ROW_REVOKED)] });
    await render();

    // The banner explains the closed composer, which points at it.
    expect(banner()).toBeTruthy();
    expect(banner()!.getAttribute("role")).toBe("alert");
    expect(banner()!.textContent).toContain(M.states.revokedTitle);
    expect(banner()!.textContent).toContain(M.states.revokedBody);
    // A revocation is a person's decision — never described as an expiry.
    expect(text()).not.toContain(M.states.expiredTitle);
    expect(text()).not.toContain(M.states.expiredBody);
    // Composer closed and saying so in the box; Send inert.
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.placeholder).toBe(M.states.composerOff);
    expect(byText(M.send)!.disabled).toBe(true);
    // History up to the cutoff stays readable, and the cutoff is stated from the server's own instant.
    expect(text()).toContain("Mia read aloud for ten minutes today.");
    expect(persisted()).toHaveLength(1);
    const cut = document.body.querySelector('[data-history="cutoff"]');
    expect(cut).toBeTruthy();
    expect(cut!.textContent).toContain(M.states.historyThrough.replace("{when}", formatDateTime(CUTOFF)));
    // Current child and recipients stay explicit in the closed state.
    expect(composerContextRow().textContent).toContain(M.about.replace("{child}", "Mia"));
    expect(composerContextRow().textContent).toContain(entry("Ms. Rivera", "teacher"));
    // The list row says the same fact, glyph + word.
    expect(rowAccess()!.getAttribute("data-row-access")).toBe("revoked");
    expect(rowAccess()!.textContent).toContain(M.states.rowEnded);
    // Opening a thread does not steal the keyboard (the A04 focus rules stand).
    expect(document.activeElement).toBe(document.body);

    // Nothing can be sent from a closed composer — by Enter or by click.
    type(composer()!, "one more thing");
    await pressEnter();
    act(() => byText(M.send)!.click());
    await settle();
    expect(sendMessage).not.toHaveBeenCalled();
    expect(pendingBubble()).toBeNull();
    expect(persisted()).toHaveLength(1);
  });

  it("access_expired on the row renders the expired copy and never the revoked one", async () => {
    listConversations.mockResolvedValue({ status: "success", data: [withAccess(ROW_EXPIRED)] });
    await render();

    expect(banner()!.textContent).toContain(M.states.expiredTitle);
    expect(banner()!.textContent).toContain(M.states.expiredBody);
    expect(text()).not.toContain(M.states.revokedTitle);
    expect(text()).not.toContain(M.states.revokedBody);
    expect(composer()!.disabled).toBe(true);
    expect(rowAccess()!.getAttribute("data-row-access")).toBe("expired");
    expect(rowAccess()!.textContent).toContain(M.states.rowEnded);
    expect(document.body.querySelector('[data-history="cutoff"]')!.textContent).toContain(
      M.states.historyThrough.replace("{when}", formatDateTime(CUTOFF)),
    );
  });

  it("REGRESSION: access_absent is the honest fallback — expired copy, never revoked — and a withheld history is an explained state, not 'no messages'", async () => {
    listConversations.mockResolvedValue({ status: "success", data: [withAccess(ROW_ABSENT)] });
    // With no trustworthy cutoff the service returns no history at all.
    listThread.mockResolvedValue({ status: "success", data: { messages: [], access: null } });
    await render();

    expect(banner()!.textContent).toContain(M.states.expiredTitle);
    expect(text()).not.toContain(M.states.revokedTitle);
    expect(composer()!.disabled).toBe(true);

    const withheld = document.body.querySelector('[data-history="withheld"]');
    expect(withheld).toBeTruthy();
    expect(withheld!.getAttribute("role")).toBe("status");
    expect(withheld!.textContent).toContain(M.states.historyWithheldTitle);
    expect(withheld!.textContent).toContain(M.states.historyWithheldBody);
    // No cutoff line (there is no cutoff), no day divider over nothing, no
    // "no messages yet" that would read as an empty inbox.
    expect(document.body.querySelector('[data-history="cutoff"]')).toBeNull();
    expect(text()).not.toContain(M.today);
    expect(text()).not.toContain(M.emptyTitle);
    expect(persisted()).toHaveLength(0);
  });

  it("a suspended seat is a pause, not an end: paused copy as a status, composer closed, no revoked/expired words", async () => {
    listConversations.mockResolvedValue({ status: "success", data: [withAccess(ROW_SUSPENDED)] });
    await render();

    expect(banner()!.getAttribute("role")).toBe("status");
    expect(banner()!.textContent).toContain(M.states.pausedTitle);
    expect(banner()!.textContent).toContain(M.states.pausedBody);
    expect(text()).not.toContain(M.states.revokedTitle);
    expect(text()).not.toContain(M.states.expiredTitle);
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.placeholder).toBe(M.states.composerOff);
    expect(rowAccess()!.getAttribute("data-row-access")).toBe("paused");
    expect(rowAccess()!.textContent).toContain(M.states.rowPaused);
    // A pause bounds the view for now, and says so.
    expect(document.body.querySelector('[data-history="cutoff"]')).toBeTruthy();
  });

  it("a pending invitation is read-only with its own copy", async () => {
    listConversations.mockResolvedValue({ status: "success", data: [withAccess(ROW_PENDING)] });
    await render();

    expect(banner()!.getAttribute("role")).toBe("status");
    expect(banner()!.textContent).toContain(M.states.pendingTitle);
    expect(banner()!.textContent).toContain(M.states.pendingBody);
    expect(text()).not.toContain(M.states.revokedTitle);
    expect(text()).not.toContain(M.states.expiredTitle);
    expect(composer()!.disabled).toBe(true);
    expect(rowAccess()!.getAttribute("data-row-access")).toBe("pending");
    expect(rowAccess()!.textContent).toContain(M.states.rowPending);
  });

  it("a current seat renders no banner, no badge and no cutoff — the field alone never closes anything", async () => {
    listConversations.mockResolvedValue({ status: "success", data: [withAccess(ROW_CURRENT)] });
    await render();

    expect(composer()!.disabled).toBe(false);
    expect(composer()!.getAttribute("aria-describedby")).toBeNull();
    expect(composer()!.placeholder).toBe(M.composer);
    expect(rowAccess()).toBeNull();
    expect(document.body.querySelector('[data-history="cutoff"]')).toBeNull();
    expect(document.body.querySelector('[data-history="withheld"]')).toBeNull();
    await compose("Thank you!");
    await settle();
    expect(sendMessage).toHaveBeenCalledWith("t-mia", "Thank you!", MIA.id);
  });
});

describe("MessagesView — every 403 reason on send picks its own copy (D01 §2 / C02)", () => {
  it.each([
    ["access_revoked", "revoked", "alert", ["expiredTitle", "pausedTitle", "pendingTitle", "notPermittedTitle"]],
    ["access_expired", "expired", "alert", ["revokedTitle", "pausedTitle", "pendingTitle", "notPermittedTitle"]],
    ["access_absent", "expired", "alert", ["revokedTitle", "pausedTitle", "pendingTitle", "notPermittedTitle"]],
    ["not_participant", "expired", "alert", ["revokedTitle", "pausedTitle", "pendingTitle", "notPermittedTitle"]],
    ["access_suspended", "paused", "status", ["revokedTitle", "expiredTitle", "pendingTitle", "notPermittedTitle"]],
    ["access_pending", "pending", "status", ["revokedTitle", "expiredTitle", "pausedTitle", "notPermittedTitle"]],
    ["messaging_not_permitted", "notPermitted", "alert", ["revokedTitle", "expiredTitle", "pausedTitle", "pendingTitle"]],
  ] as const)(
    "REGRESSION: 403 %s → %s copy, composer closed, draft kept, focus on the banner, nothing rendered as sent",
    async (code, key, role, others) => {
      sendMessage.mockResolvedValueOnce(refusal403(code));
      await render();
      const before = persisted().length;
      const reads = listConversations.mock.calls.length;

      await compose("Thank you!");
      await settle();

      const titles = M.states as Record<string, string>;
      expect(banner()).toBeTruthy();
      expect(banner()!.getAttribute("role")).toBe(role);
      expect(banner()!.textContent).toContain(titles[`${key}Title`]);
      expect(banner()!.textContent).toContain(titles[`${key}Body`]);
      for (const other of others) expect(text()).not.toContain(titles[other]);
      // The composer cannot take focus, so the banner that explains it does.
      expect(document.activeElement).toBe(banner());
      expect(composer()!.disabled).toBe(true);
      expect(composer()!.placeholder).toBe(M.states.composerOff);
      expect(byText(M.send)!.disabled).toBe(true);
      // The words stay where they were typed; nothing is shown as sent.
      expect(composer()!.value).toBe("Thank you!");
      expect(pendingBubble()).toBeNull();
      expect(persisted()).toHaveLength(before);
      // The list is re-read so the row carries the fact the refusal proved.
      expect(listConversations.mock.calls.length).toBeGreaterThan(reads);
      // History the parent was reading is untouched.
      expect(text()).toContain("Mia read aloud for ten minutes today.");
    },
  );

  it("a 403 refusal's own list re-read cannot take the banner, the draft or the selection away", async () => {
    // After the refusal the child-scoped re-read returns the row as ENDED.
    let reads = 0;
    listConversations.mockImplementation(() => {
      reads += 1;
      return Promise.resolve({ status: "success", data: reads === 1 ? MIA_THREADS : [withAccess(ROW_REVOKED)] });
    });
    sendMessage.mockResolvedValueOnce(refusal403("access_revoked"));
    await render();
    await compose("Thank you!");
    await settle();

    expect(reads).toBeGreaterThan(1);
    expect(banner()!.textContent).toContain(M.states.revokedTitle);
    expect(composer()!.value).toBe("Thank you!");
    // The row and the banner now say the same thing, and the cutoff is stated.
    expect(rowAccess()!.getAttribute("data-row-access")).toBe("revoked");
    expect(document.body.querySelector('[data-history="cutoff"]')).toBeTruthy();
  });
});

describe("MessagesView — draft preserved on learner mismatch (D01 §2)", () => {
  it("REGRESSION: the mismatch banner is an alert, the draft stays in its original context, and a real child switch is the only thing that clears it", async () => {
    sendMessage.mockResolvedValueOnce(MISMATCH);
    await render();
    await compose("Could we review Mia's reading goal this week?");
    await settle();

    // role="alert", naming the child captured AT SEND TIME.
    const alert = [...document.body.querySelectorAll('[role="alert"]')].find((el) =>
      (el.textContent ?? "").includes(M.states.mismatchTitle),
    );
    expect(alert).toBeTruthy();
    expect(alert!.textContent).toContain(M.states.mismatchBody.replace("{child}", "Mia"));
    // The words are back in the composer, which is live (not blocked) and focused.
    expect(composer()!.value).toBe("Could we review Mia's reading goal this week?");
    expect(composer()!.disabled).toBe(false);
    expect(document.activeElement).toBe(composer());
    expect(persisted()).toHaveLength(1);
    expect(pendingBubble()).toBeNull();

    // A real child switch remounts the composer: the draft is gone, and it
    // never appears under — or is sent to — the other child's thread.
    learnerCtx = { status: "success", learners: [MIA, THEO], activeLearner: THEO };
    await rerender();
    expect(text()).toContain("Mr. Lane");
    expect(composer()!.value).toBe("");
    expect(text()).not.toContain("Could we review Mia's reading goal this week?");
    expect(text()).not.toContain(M.states.mismatchTitle);
    expect(sendMessage).toHaveBeenCalledTimes(1);
    expect(sendMessage).not.toHaveBeenCalledWith("t-theo", expect.anything(), expect.anything());
  });
});

describe("MessagesView — long-translation check (D01)", () => {
  it("D01 long-translation check: ~3× banner copy, the closed-composer hint and the row badge render in full and wrap", async () => {
    LONG.on = true;
    listConversations.mockResolvedValue({ status: "success", data: [withAccess(ROW_REVOKED)] });
    await render();

    const longTitle = stretch(M.states.revokedTitle);
    const longBody = stretch(M.states.revokedBody);
    expect(longTitle.length).toBeGreaterThan(M.states.revokedTitle.length * 2.5);
    expect(bannerTitle()!.textContent).toContain(longTitle);
    expect(bannerBody()!.textContent).toContain(longBody);
    for (const el of [banner()!, bannerTitle()!, bannerBody()!]) {
      expect(el.className).not.toMatch(/truncate|whitespace-nowrap|overflow-hidden/);
    }
    expect(banner()!.className).toContain("flex-wrap");
    // The closed composer's hint carries the stretched string in full.
    expect(composer()!.placeholder).toBe(stretch(M.states.composerOff));
    // Send never clips its label; the row badge and the cutoff line may wrap.
    expect(byText(stretch(M.send))!.className).not.toMatch(/whitespace-nowrap|truncate/);
    expect(rowAccess()!.className).toContain("flex-wrap");
    expect(rowAccess()!.textContent).toContain(stretch(M.states.rowEnded));
    const cut = document.body.querySelector('[data-history="cutoff"]') as HTMLElement;
    expect(cut.className).toContain("flex-wrap");
    expect(cut.className).not.toMatch(/truncate|whitespace-nowrap/);
  });
});

describe("MessagesView — the retained draft is never re-bound to another child (D01 fix-1 / verifier F1)", () => {
  /**
   * Household scope; Mia's thread is open. The send is refused with a 409 and
   * the list re-read that follows now says the same thread is about THEO. The
   * composer does not remount (same child, scope and conversation), so the
   * parent's words are still in it under a pane relabelled "about Theo".
   */
  const moved = { ...MIA_THREADS[0], learnerId: THEO.id };
  function movingHousehold() {
    let householdReads = 0;
    listConversations.mockImplementation((learnerId?: string) => {
      if (learnerId) {
        return Promise.resolve({ status: "success", data: learnerId === MIA.id ? MIA_THREADS : THEO_THREADS });
      }
      householdReads += 1;
      return Promise.resolve({
        status: "success",
        data: householdReads === 1 ? HOUSEHOLD : [moved, ...THEO_THREADS, GENERAL],
      });
    });
    return () => householdReads;
  }
  const intents = () => sendMessage.mock.calls.map((c) => c[2]);

  it("REGRESSION (verifier §5.1): a second Send after the 409 carries the child the words were COMPOSED FOR — never the thread's new child — and is refused again", async () => {
    const householdReads = movingHousehold();
    await render();
    act(() => byText(M.scope.household)!.click());
    await settle();

    sendMessage.mockResolvedValueOnce(MISMATCH);
    await compose("Could we review Mia's reading goal this week?");
    await settle();
    expect(householdReads()).toBeGreaterThan(1);
    expect(aboutLabels("Theo").length).toBeGreaterThan(0);
    expect(text()).toContain(M.states.mismatchBody.replace("{child}", "Mia"));
    // The way out is said in words, naming the composed-for child.
    expect(text()).toContain(M.states.mismatchNext.replace("{child}", "Mia"));
    expect(composer()!.value).toBe("Could we review Mia's reading goal this week?");

    // A natural retry: the service (a 201 here, had the intent been Theo's)
    // must never be asked to file Mia's words under Theo.
    sendMessage.mockResolvedValueOnce(MISMATCH);
    await act(async () => {
      byText(M.send)!.click();
    });
    await settle();

    expect(sendMessage).toHaveBeenCalledTimes(2);
    expect(intents()).toEqual([MIA.id, MIA.id]);
    for (const intent of intents()) expect(intent).not.toBe(THEO.id);
    // Refused again: the draft is still here, still explained for Mia.
    expect(composer()!.value).toBe("Could we review Mia's reading goal this week?");
    expect(text()).toContain(M.states.mismatchBody.replace("{child}", "Mia"));
    expect(text()).not.toContain(M.states.mismatchBody.replace("{child}", "Theo"));
    expect(persisted()).toHaveLength(1);
    expect(pendingBubble()).toBeNull();
  });

  it("even edited words stay pinned while the refused draft is held; a 201 for them is rendered only from the row the server returned", async () => {
    movingHousehold();
    await render();
    act(() => byText(M.scope.household)!.click());
    await settle();
    sendMessage.mockResolvedValueOnce(MISMATCH);
    await compose("Could we review Mia's reading goal?");
    await settle();

    type(composer()!, "Could we review Mia's reading goal? Thursday works.");
    sendMessage.mockResolvedValueOnce({
      status: "success",
      data: { ...PERSISTED, id: "m-3", body: "Could we review Mia's reading goal? Thursday works." },
    });
    await act(async () => {
      byText(M.send)!.click();
    });
    await settle();
    expect(intents()).toEqual([MIA.id, MIA.id]);
    expect(persisted()).toHaveLength(2);
    expect(text()).not.toContain(M.states.mismatchTitle);
  });

  it("clearing the box ends the hold: the next message is a NEW composition for the conversation as it is now labelled", async () => {
    movingHousehold();
    await render();
    act(() => byText(M.scope.household)!.click());
    await settle();
    sendMessage.mockResolvedValueOnce(MISMATCH);
    await compose("Could we review Mia's reading goal?");
    await settle();
    expect(text()).toContain(M.states.mismatchTitle);

    // The parent empties the composer: no refused words remain, so the
    // explanation goes with them and the pin is released.
    type(composer()!, "");
    await settle();
    expect(text()).not.toContain(M.states.mismatchTitle);
    expect(composer()!.value).toBe("");

    // What is typed next is written under the "about Theo" label the pane
    // now truthfully shows, and goes out under Theo's intent.
    expect(aboutLabels("Theo").length).toBeGreaterThan(0);
    await compose("Hi Ms. Rivera — about Theo's schedule.");
    await settle();
    expect(intents()).toEqual([MIA.id, THEO.id]);
    expect(persisted()).toHaveLength(2);
  });

  it("the pin is per phase, not per thread: a real child switch still remounts the composer and sends nothing", async () => {
    movingHousehold();
    await render();
    act(() => byText(M.scope.household)!.click());
    await settle();
    sendMessage.mockResolvedValueOnce(MISMATCH);
    await compose("Could we review Mia's reading goal?");
    await settle();

    learnerCtx = { status: "success", learners: [MIA, THEO], activeLearner: THEO };
    await rerender();
    expect(composer()!.value).toBe("");
    expect(text()).not.toContain(M.states.mismatchTitle);
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });
});

describe("MessagesView — a 403 naming no access reason (D01 fix-1 / verifier F2)", () => {
  it("REGRESSION (verifier §5.2): comms-svc's active-role refusal (403 { error: 'Forbidden role', code: 'FORBIDDEN_ROLE' }) is not rendered as an expired conversation", async () => {
    sendMessage.mockResolvedValueOnce(FORBIDDEN_ROLE);
    await render();
    await compose("Thank you!");
    await settle();

    expect(text()).not.toContain(M.states.expiredBody);
    expect(text()).not.toContain(M.states.expiredTitle);
    expect(text()).toContain(M.states.failedTitle);
    expect(text()).toContain(M.states.rejectedBody);
    expect(composer()!.disabled).toBe(false);
    expect(composer()!.value).toBe("Thank you!");
    // Focus returns to the words, as for any failed send.
    expect(document.activeElement).toBe(composer());
    // The row's own `access` still says current, and nothing contradicts it.
    expect(rowAccess()).toBeNull();
  });

  it("the board's fallback is kept for the reasons the service NAMES: access_absent and not_participant still read as ended access", async () => {
    sendMessage.mockResolvedValueOnce(refusal403("access_absent"));
    await render();
    await compose("Thank you!");
    await settle();
    expect(banner()!.textContent).toContain(M.states.expiredTitle);
    expect(composer()!.disabled).toBe(true);
  });
});

describe("MessagesView — the cutoff instant follows the active locale (D01 fix-1 / verifier F5)", () => {
  it("renders `visibleThrough` with next-intl's locale, not a hard-coded English format", async () => {
    LOCALE.value = "de";
    listConversations.mockResolvedValue({ status: "success", data: [withAccess(ROW_REVOKED)] });
    await render();
    const cut = document.body.querySelector('[data-history="cutoff"]') as HTMLElement;
    const de = formatDateTime(CUTOFF, "de");
    const en = formatDateTime(CUTOFF, "en");
    expect(de).not.toBe(en);
    expect(cut.textContent).toContain(M.states.historyThrough.replace("{when}", de));
    expect(cut.textContent).not.toContain(en);
  });
});

describe("MessagesView — hit targets (D01 a11y principles, verifier F6)", () => {
  it("the composer field and Send are ≥44 px tall by class", async () => {
    await render();
    expect(composer()!.className).toContain("h-11");
    expect(byText(M.send)!.className).toContain("min-h-11");
  });
});

/**
 * comms-svc puts `access` ON THE 403 BODY of a refused send
 * (`403 { error, access }`, routes/messages.ts); the transport keeps the
 * whole body on `error.details`.
 */
const refusal403WithAccess = (error: string, a: ConversationAccess) => ({
  status: "error",
  error: { code: "SVC_403", message: error, ref: "AIVO-SVC-403", details: { error, access: a } },
});
const LIST_FAILED = { status: "error", error: { code: "SVC_503", message: "comms request failed", ref: "AIVO-SVC-503" } };

describe("MessagesView — the cutoff is stated from the 403 body when the re-read cannot say it (fix-2 / verifier F3)", () => {
  it("REGRESSION (verify-1 §5.3): 403 { access_revoked, access } whose list re-read FAILS — banner, closed composer, draft, stale banner AND the cutoff from the refusal's own `access`", async () => {
    let reads = 0;
    listConversations.mockImplementation(() => {
      reads += 1;
      return Promise.resolve(reads === 1 ? { status: "success", data: MIA_THREADS } : LIST_FAILED);
    });
    sendMessage.mockResolvedValueOnce(refusal403WithAccess("access_revoked", ROW_REVOKED));
    await render();
    expect(document.body.querySelector('[data-history="cutoff"]')).toBeNull();
    await compose("Thank you!");
    await settle();

    expect(reads).toBeGreaterThan(1);
    expect(banner()!.textContent).toContain(M.states.revokedTitle);
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Thank you!");
    expect(text()).toContain(M.states.staleTitle);
    // The row still says `current` (its re-read failed), so no badge…
    expect(rowAccess()).toBeNull();
    // …but the frozen history is stated from the server's own instant on the 403 body.
    const cut = document.body.querySelector('[data-history="cutoff"]') as HTMLElement | null;
    expect(cut).toBeTruthy();
    expect(cut!.textContent).toContain(M.states.historyThrough.replace("{when}", formatDateTime(CUTOFF, "en")));
    // History the parent was reading is untouched; nothing rendered as sent.
    expect(text()).toContain("Mia read aloud for ten minutes today.");
    expect(persisted()).toHaveLength(1);
  });

  it("a 403 whose body says the history is WITHHELD renders the explained note, not a cutoff, before any re-read", async () => {
    listConversations.mockImplementation(() => Promise.resolve(LIST_FAILED));
    listConversations.mockResolvedValueOnce({ status: "success", data: MIA_THREADS });
    sendMessage.mockResolvedValueOnce(refusal403WithAccess("access_absent", ROW_ABSENT));
    await render();
    await compose("Thank you!");
    await settle();
    expect(banner()!.textContent).toContain(M.states.expiredTitle);
    expect(document.body.querySelector('[data-history="withheld"]')).toBeTruthy();
    expect(document.body.querySelector('[data-history="cutoff"]')).toBeNull();
  });

  it("a 403 with NO `access` on the body still closes the composer; the cutoff waits for a row that states it (nothing invented)", async () => {
    let reads = 0;
    listConversations.mockImplementation(() => {
      reads += 1;
      return Promise.resolve(reads === 1 ? { status: "success", data: MIA_THREADS } : LIST_FAILED);
    });
    sendMessage.mockResolvedValueOnce(refusal403("access_revoked"));
    await render();
    await compose("Thank you!");
    await settle();
    expect(composer()!.disabled).toBe(true);
    expect(banner()!.textContent).toContain(M.states.revokedTitle);
    expect(document.body.querySelector('[data-history="cutoff"]')).toBeNull();
  });
});

describe("MessagesView — phone-width polish on the composer context row (fix-2 / verifier F6)", () => {
  it("the child caption and the recipients wrap (min-w-0 break-words); only the subject line may truncate", async () => {
    await render();
    const row = composerContextRow();
    const group = row.querySelector('[role="group"]') as HTMLElement;
    expect(group.className).toContain("break-words");
    expect(group.className).toContain("min-w-0");
    expect(group.className).not.toMatch(/truncate|whitespace-nowrap/);
    const about = [...row.querySelectorAll("span")].find(
      (el) => (el.textContent ?? "").trim() === M.about.replace("{child}", "Mia"),
    ) as HTMLElement;
    expect(about.className).toContain("break-words");
    expect(about.className).not.toMatch(/truncate|whitespace-nowrap/);
    expect(row.className).toContain("flex-wrap");
  });
});

/* ------------------------------------------------------------------------ */
/* Fix round 3 — verifier F2 (thread read's access) / F3 (lifted pause)     */
/* ------------------------------------------------------------------------ */

const cutoffLine = () => document.body.querySelector('[data-history="cutoff"]') as HTMLElement | null;

describe("MessagesView — the thread read's own `access` closes the composer (fix-3 / verifier F2)", () => {
  it("REGRESSION (verify-2 §5.1): list row CURRENT, thread read access REVOKED → closed composer, revoked alert, cutoff from the read, child + recipients explicit, nothing sent", async () => {
    listConversations.mockResolvedValue({ status: "success", data: [withAccess(ROW_CURRENT)] });
    listThread.mockResolvedValue({ status: "success", data: { messages: HISTORY, access: ROW_REVOKED } });
    await render();
    expect(text()).toContain(M.states.revokedTitle);
    expect(banner()!.getAttribute("role")).toBe("alert");
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.placeholder).toBe(M.states.composerOff);
    expect(byText(M.send)!.disabled).toBe(true);
    expect(cutoffLine()!.textContent).toContain(M.states.historyThrough.replace("{when}", formatDateTime(CUTOFF, "en")));
    // The row said current, so no badge is invented for it; opening moved no focus.
    expect(rowAccess()).toBeNull();
    expect(document.activeElement).toBe(document.body);
    expect(composerContextRow().textContent).toContain(M.about.replace("{child}", "Mia"));
    expect(composerContextRow().textContent).toContain(entry("Ms. Rivera", "teacher"));
    type(composer()!, "one more thing");
    await pressEnter();
    act(() => byText(M.send)!.click());
    await settle();
    expect(sendMessage).not.toHaveBeenCalled();
    expect(persisted()).toHaveLength(1);
  });

  it("a thread read whose access is SUSPENDED renders the paused status banner and the bounded-history line from the read", async () => {
    listConversations.mockResolvedValue({ status: "success", data: [withAccess(ROW_CURRENT)] });
    listThread.mockResolvedValue({ status: "success", data: { messages: HISTORY, access: ROW_SUSPENDED } });
    await render();
    expect(banner()!.getAttribute("role")).toBe("status");
    expect(banner()!.textContent).toContain(M.states.pausedTitle);
    expect(composer()!.disabled).toBe(true);
    expect(cutoffLine()).toBeTruthy();
    for (const k of ["revokedTitle", "expiredTitle"] as const) expect(text()).not.toContain(M.states[k]);
  });

  it("a thread read that WITHHOLDS the history renders the explained note (no cutoff, no TODAY) from the read alone", async () => {
    listConversations.mockResolvedValue({ status: "success", data: [withAccess(ROW_CURRENT)] });
    listThread.mockResolvedValue({ status: "success", data: { messages: [], access: ROW_ABSENT } });
    await render();
    expect(document.body.querySelector('[data-history="withheld"]')).toBeTruthy();
    expect(cutoffLine()).toBeNull();
    expect(text()).not.toContain(M.today);
    expect(text()).not.toContain(M.emptyTitle);
    expect(banner()!.textContent).toContain(M.states.expiredTitle);
  });

  it("control: a thread read with no `access` (older service) claims nothing", async () => {
    listConversations.mockResolvedValue({ status: "success", data: [withAccess(ROW_CURRENT)] });
    await render();
    expect(banner()).toBeNull();
    expect(composer()!.disabled).toBe(false);
    expect(cutoffLine()).toBeNull();
  });
});

describe("MessagesView — a lifted pause / pending block reopens the composer when a LATER list read says current (fix-3 / verifier F3)", () => {
  it("REGRESSION (verify-2 §5.2): 403 access_suspended, then every list read says CURRENT → paused banner and cutoff gone, composer live with the draft, transcript re-read; pane and row agree", async () => {
    listConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [withAccess(ROW_CURRENT)] }));
    sendMessage.mockResolvedValueOnce(refusal403WithAccess("access_suspended", ROW_SUSPENDED));
    await render();
    const threadReads = listThread.mock.calls.length;
    await compose("Thank you!");
    await settle();
    expect(listConversations.mock.calls.length).toBeGreaterThan(1);
    expect(rowAccess()).toBeNull();
    expect(text()).not.toContain(M.states.pausedTitle);
    expect(cutoffLine()).toBeNull();
    expect(composer()!.disabled).toBe(false);
    expect(composer()!.value).toBe("Thank you!");
    expect(composer()!.getAttribute("aria-describedby")).toBeNull();
    expect(listThread.mock.calls.length).toBeGreaterThan(threadReads);
    expect(persisted()).toHaveLength(1);
    expect(pendingBubble()).toBeNull();
  });

  it("the same for a waiting invitation (403 access_pending → row current)", async () => {
    listConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [withAccess(ROW_CURRENT)] }));
    sendMessage.mockResolvedValueOnce(refusal403WithAccess("access_pending", ROW_PENDING));
    await render();
    await compose("Thank you!");
    await settle();
    expect(text()).not.toContain(M.states.pendingTitle);
    expect(composer()!.disabled).toBe(false);
    expect(composer()!.value).toBe("Thank you!");
  });

  it("control: the re-read still says SUSPENDED → the pause stays and the row carries the badge", async () => {
    let reads = 0;
    listConversations.mockImplementation(() => {
      reads += 1;
      return Promise.resolve({ status: "success", data: [withAccess(reads === 1 ? ROW_CURRENT : ROW_SUSPENDED)] });
    });
    sendMessage.mockResolvedValueOnce(refusal403WithAccess("access_suspended", ROW_SUSPENDED));
    await render();
    await compose("Thank you!");
    await settle();
    expect(rowAccess()!.getAttribute("data-row-access")).toBe("paused");
    expect(banner()!.textContent).toContain(M.states.pausedTitle);
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Thank you!");
    expect(cutoffLine()).toBeTruthy();
  });

  it("control: a FAILED re-read is not a later statement → the pause stays (cutoff from the 403 body, list stale)", async () => {
    let reads = 0;
    listConversations.mockImplementation(() => {
      reads += 1;
      return Promise.resolve(reads === 1 ? { status: "success", data: [withAccess(ROW_CURRENT)] } : LIST_FAILED);
    });
    sendMessage.mockResolvedValueOnce(refusal403WithAccess("access_suspended", ROW_SUSPENDED));
    await render();
    await compose("Thank you!");
    await settle();
    expect(banner()!.textContent).toContain(M.states.pausedTitle);
    expect(composer()!.disabled).toBe(true);
    expect(cutoffLine()).toBeTruthy();
    expect(text()).toContain(M.states.staleTitle);
  });

  it("an END is immutable: 403 access_revoked stays closed although every later row read says current", async () => {
    listConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [withAccess(ROW_CURRENT)] }));
    sendMessage.mockResolvedValueOnce(refusal403WithAccess("access_revoked", ROW_REVOKED));
    await render();
    await compose("Thank you!");
    await settle();
    expect(listConversations.mock.calls.length).toBeGreaterThan(1);
    expect(banner()!.textContent).toContain(M.states.revokedTitle);
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Thank you!");
    expect(cutoffLine()).toBeTruthy();
  });
});

/**
 * Fix round 4 (verify-3 F1): the 409 PIN survives every later refusal of the
 * same words. Household scope; read 1 labels Mia's thread "about Mia", every
 * later read labels it "about Theo" (fresh objects, as JSON parsing yields)
 * and CURRENT — so if the pin were ever dropped, the next Send would derive
 * its intent from the row and file Mia's words under Theo (the service would
 * answer 201).
 */
const relabelledCurrent = () => {
  let householdReads = 0;
  listConversations.mockImplementation((learnerId?: string) => {
    if (learnerId) return Promise.resolve({ status: "success", data: [withAccess(ROW_CURRENT)] });
    householdReads += 1;
    return Promise.resolve({
      status: "success",
      data: [{ ...withAccess(ROW_CURRENT), learnerId: householdReads === 1 ? MIA.id : THEO.id }],
    });
  });
  return () => householdReads;
};
const intentsSent = () => sendMessage.mock.calls.map((c) => c[2]);
const TRANSPORT_FAILED = { status: "error", error: { code: "SERVICE_UNREACHABLE", message: "" } };

describe("MessagesView — the 409 pin survives a later refusal of the same words (fix-4 / verifier F1)", () => {
  const DRAFT = "Could we review Mia's reading goal this week?";

  it("REGRESSION (verify-3 §5.1): 409 (pinned to Mia) → 403 access_suspended → a later read says current → composer live with the draft, the mismatch banner BACK naming Mia, and the next Send still carries Mia — never Theo", async () => {
    relabelledCurrent();
    sendMessage
      .mockResolvedValueOnce(MISMATCH)
      .mockResolvedValueOnce(refusal403WithAccess("access_suspended", ROW_SUSPENDED))
      .mockResolvedValueOnce({ status: "success", data: { ...PERSISTED, body: DRAFT } });
    await render();
    act(() => byText(M.scope.household)!.click());
    await settle();

    await compose(DRAFT);
    await settle();
    expect(text()).toContain(M.states.mismatchBody.replace("{child}", "Mia"));
    expect(aboutLabels("Theo").length).toBeGreaterThan(0);
    expect(intentsSent()).toEqual([MIA.id]);

    // The pause: the newer refusal's banner replaces the mismatch one while the box is closed…
    await act(async () => { byText(M.send)!.click(); });
    await settle();
    expect(intentsSent()).toEqual([MIA.id, MIA.id]);
    // …and lifts on the later current read: draft intact, box live, the pin (and its banner) restored.
    expect(composer()!.disabled).toBe(false);
    expect(composer()!.value).toBe(DRAFT);
    expect(text()).not.toContain(M.states.pausedTitle);
    expect(text()).toContain(M.states.mismatchBody.replace("{child}", "Mia"));
    expect(document.activeElement).toBe(composer());

    await act(async () => { byText(M.send)!.click(); });
    await settle();
    expect(intentsSent()).toEqual([MIA.id, MIA.id, MIA.id]);
    expect(intentsSent()[2]).not.toBe(THEO.id);
    // Accepted at last: the bubble is the row the server returned, the pin ends with it.
    expect(persisted()).toHaveLength(2);
    expect(composer()!.value).toBe("");
    expect(text()).not.toContain(M.states.mismatchTitle);
  });

  it("control: 409 (pinned) → 403 access_revoked is an END — closed composer, revoked alert, draft intact, Enter and click send nothing, and every later current read leaves it closed", async () => {
    relabelledCurrent();
    sendMessage.mockResolvedValueOnce(MISMATCH).mockResolvedValueOnce(refusal403WithAccess("access_revoked", ROW_REVOKED));
    await render();
    act(() => byText(M.scope.household)!.click());
    await settle();
    await compose(DRAFT);
    await settle();
    await act(async () => { byText(M.send)!.click(); });
    await settle();
    expect(intentsSent()).toEqual([MIA.id, MIA.id]);
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe(DRAFT);
    expect(banner()!.getAttribute("role")).toBe("alert");
    expect(banner()!.textContent).toContain(M.states.revokedTitle);
    expect(text()).not.toContain(M.states.mismatchTitle);
    expect(cutoffLine()).toBeTruthy();
    await pressEnter();
    await act(async () => { byText(M.send)!.click(); });
    await settle();
    expect(sendMessage).toHaveBeenCalledTimes(2);
    expect(persisted()).toHaveLength(1);
    expect(pendingBubble()).toBeNull();
    expect(composer()!.disabled).toBe(true);
  });

  it("409 (pinned) → a transport failure → Retry re-sends the SAME words under Mia (never the relabelled row's Theo), and the 409 that answers brings the mismatch banner back", async () => {
    relabelledCurrent();
    sendMessage.mockResolvedValueOnce(MISMATCH).mockResolvedValueOnce(TRANSPORT_FAILED).mockResolvedValueOnce(MISMATCH);
    await render();
    act(() => byText(M.scope.household)!.click());
    await settle();
    await compose(DRAFT);
    await settle();
    await act(async () => { byText(M.send)!.click(); });
    await settle();
    expect(text()).toContain(M.states.failedTitle);
    expect(composer()!.value).toBe(DRAFT);
    await act(async () => { byText(M.states.retry)!.click(); });
    await settle();
    expect(sendMessage).toHaveBeenCalledTimes(3);
    expect(sendMessage.mock.calls[2][1]).toBe(DRAFT);
    expect(intentsSent()).toEqual([MIA.id, MIA.id, MIA.id]);
    expect(text()).toContain(M.states.mismatchBody.replace("{child}", "Mia"));
    expect(persisted()).toHaveLength(1);
  });

  it("clearing the box while a failed send holds the pin releases it: the next words are a NEW message for the conversation as it is now labelled", async () => {
    relabelledCurrent();
    sendMessage
      .mockResolvedValueOnce(MISMATCH)
      .mockResolvedValueOnce(TRANSPORT_FAILED)
      .mockResolvedValueOnce({ status: "success", data: { ...PERSISTED, id: "m-3", body: "Hi Ms. Rivera — about Theo's schedule." } });
    await render();
    act(() => byText(M.scope.household)!.click());
    await settle();
    await compose(DRAFT);
    await settle();
    await act(async () => { byText(M.send)!.click(); });
    await settle();
    expect(text()).toContain(M.states.failedTitle);
    type(composer()!, "");
    await settle();
    expect(text()).not.toContain(M.states.failedTitle);
    expect(text()).not.toContain(M.states.mismatchTitle);
    await compose("Hi Ms. Rivera — about Theo's schedule.");
    await settle();
    expect(intentsSent()).toEqual([MIA.id, MIA.id, THEO.id]);
    expect(persisted()).toHaveLength(2);
  });
});

/**
 * Fix round 4 (verify-3 F2): the list row and the thread read are weighed by
 * ONE rule — an end recorded on either is immutable; otherwise the thread
 * read (the later statement: issued after the list read on open, re-read
 * beside the list after every refusal, and re-read once more whenever a new
 * row disagrees with it) decides. A paused row therefore never closes the
 * composer, nor prints a cutoff, over a later read that says current and
 * returns a message after that instant.
 */
const AFTER_CUTOFF: Message = { id: "m-9", conversationId: "t-mia", authorId: "u-rivera", mine: false, body: "Sent after the pause lifted.", sentAt: "2026-09-21T10:00:00.000Z" };

describe("MessagesView — read-path precedence between the list row and the thread read (fix-4 / verifier F2)", () => {
  it("REGRESSION (verify-3 §5.2): a SUSPENDED row over a LATER thread read that says current and returns a message after the row's cutoff → composer live, no banner, no cutoff beneath that message", async () => {
    listConversations.mockResolvedValue({ status: "success", data: [withAccess(ROW_SUSPENDED)] });
    listThread.mockResolvedValue({ status: "success", data: { messages: [...HISTORY, AFTER_CUTOFF], access: ROW_CURRENT } });
    await render();
    expect(text()).toContain(AFTER_CUTOFF.body);
    expect(cutoffLine()).toBeNull();
    expect(text()).not.toContain(M.states.historyThrough.replace("{when}", formatDateTime(CUTOFF, "en")));
    expect(composer()!.disabled).toBe(false);
    expect(banner()).toBeNull();
    expect(text()).not.toContain(M.states.pausedTitle);
    // The read came after the row: it is the newer statement as it is — nothing is re-read.
    expect(listThread).toHaveBeenCalledTimes(1);
  });

  it("a row NEWER than the read (a list-only re-read after a 409) that disagrees with it is answered by exactly ONE thread re-read; when that still says current the read decides, and a service that keeps disagreeing with itself is not polled", async () => {
    let reads = 0;
    listConversations.mockImplementation(() => {
      reads += 1;
      return Promise.resolve({ status: "success", data: [withAccess(reads === 1 ? ROW_CURRENT : ROW_SUSPENDED)] });
    });
    listThread.mockResolvedValue({ status: "success", data: { messages: HISTORY, access: ROW_CURRENT } });
    sendMessage.mockResolvedValueOnce(MISMATCH);
    await render();
    await compose("Thank you!");
    await settle();
    await settle();
    await settle();
    // The open (1) plus the one re-read the newer, disagreeing row triggered (2) — nothing more.
    expect(listThread).toHaveBeenCalledTimes(2);
    expect(reads).toBe(2);
    expect(text()).toContain(M.states.mismatchTitle);
    expect(composer()!.disabled).toBe(false);
    expect(banner()).toBeNull();
    expect(cutoffLine()).toBeNull();
    expect(composer()!.value).toBe("Thank you!");
  });

  it("a current row over a later thread read that says SUSPENDED closes the composer with the paused status and the cutoff from the read (the read decides both ways)", async () => {
    listConversations.mockResolvedValue({ status: "success", data: [withAccess(ROW_CURRENT)] });
    listThread.mockResolvedValue({ status: "success", data: { messages: HISTORY, access: ROW_SUSPENDED } });
    await render();
    expect(banner()!.getAttribute("role")).toBe("status");
    expect(banner()!.textContent).toContain(M.states.pausedTitle);
    expect(composer()!.disabled).toBe(true);
    expect(cutoffLine()).toBeTruthy();
    // The read is the later statement; nothing is re-read.
    expect(listThread).toHaveBeenCalledTimes(1);
  });

  it("control (verify-3 §5.3): an END on the row is immutable — a thread read that says current never reopens it, and the cutoff is the row's", async () => {
    listConversations.mockResolvedValue({ status: "success", data: [withAccess(ROW_REVOKED)] });
    listThread.mockResolvedValue({ status: "success", data: { messages: HISTORY, access: ROW_CURRENT } });
    await render();
    expect(composer()!.disabled).toBe(true);
    expect(banner()!.textContent).toContain(M.states.revokedTitle);
    expect(cutoffLine()).toBeTruthy();
    expect(listThread).toHaveBeenCalledTimes(1);
  });

  it("an END on the read is immutable too: a current row never keeps the composer open over a read that says revoked", async () => {
    listConversations.mockResolvedValue({ status: "success", data: [withAccess(ROW_CURRENT)] });
    listThread.mockResolvedValue({ status: "success", data: { messages: HISTORY, access: ROW_REVOKED } });
    await render();
    expect(composer()!.disabled).toBe(true);
    expect(banner()!.textContent).toContain(M.states.revokedTitle);
    expect(cutoffLine()).toBeTruthy();
  });

  it("a refusal re-reads the thread ALONGSIDE the list, so the two stay coeval; while they still disagree after a 403 the closed reading stands", async () => {
    let reads = 0;
    listConversations.mockImplementation(() => {
      reads += 1;
      return Promise.resolve({ status: "success", data: [withAccess(reads === 1 ? ROW_CURRENT : ROW_SUSPENDED)] });
    });
    // The thread stub keeps answering `current` (an older service state); the row and the refusal say paused.
    listThread.mockResolvedValue({ status: "success", data: { messages: HISTORY, access: ROW_CURRENT } });
    sendMessage.mockResolvedValueOnce(refusal403WithAccess("access_suspended", ROW_SUSPENDED));
    await render();
    const threadReads = listThread.mock.calls.length;
    await compose("Thank you!");
    await settle();
    await settle();
    expect(listThread.mock.calls.length).toBeGreaterThan(threadReads);
    expect(banner()!.textContent).toContain(M.states.pausedTitle);
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Thank you!");
    expect(document.activeElement).toBe(banner());
    expect(cutoffLine()).toBeTruthy();
    expect(rowAccess()!.getAttribute("data-row-access")).toBe("paused");
  });

  it("after a 409 (a list-only re-read) a row that now says SUSPENDED is checked against a fresh thread read before the composer closes: the read confirms it → paused status beneath the mismatch alert, cutoff from the read", async () => {
    let reads = 0;
    listConversations.mockImplementation(() => {
      reads += 1;
      return Promise.resolve({ status: "success", data: [withAccess(reads === 1 ? ROW_CURRENT : ROW_SUSPENDED)] });
    });
    let threadReads = 0;
    listThread.mockImplementation(() => {
      threadReads += 1;
      return Promise.resolve({ status: "success", data: { messages: HISTORY, access: threadReads === 1 ? ROW_CURRENT : ROW_SUSPENDED } });
    });
    sendMessage.mockResolvedValueOnce(MISMATCH);
    await render();
    await compose("Thank you!");
    await settle();
    await settle();
    expect(threadReads).toBe(2);
    expect(text()).toContain(M.states.mismatchTitle);
    expect(banner()!.textContent).toContain(M.states.pausedTitle);
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Thank you!");
    expect(cutoffLine()).toBeTruthy();
  });
});

describe("MessagesView — a transient block ends only on a list read that lands AFTER the refusal (fix-5 / verifier round-4 F1)", () => {
  /**
   * Read 1 on open; read 2 is DEFERRED (the re-read an accepted send
   * triggers — issued BEFORE the next send); every later read (the refusal's
   * own re-reads) is `later`. Each payload is a fresh object, as the
   * transport's JSON parse yields.
   */
  function listReads(list2: { promise: Promise<unknown> }, later: { promise: Promise<unknown> }) {
    let reads = 0;
    listConversations.mockImplementation(() => {
      reads += 1;
      if (reads === 1) return Promise.resolve({ status: "success", data: [withAccess(ROW_CURRENT)] });
      if (reads === 2) return list2.promise;
      return later.promise;
    });
    return () => reads;
  }
  function threadReads(later: { promise: Promise<unknown> }) {
    let n = 0;
    listThread.mockImplementation(() => {
      n += 1;
      return n === 1 ? Promise.resolve({ status: "success", data: { messages: HISTORY, access: ROW_CURRENT } }) : later.promise;
    });
    return () => n;
  }

  it("REGRESSION (verify-4 §5.1 A): a list read issued BEFORE the send (the one an accepted send triggers) that resolves during the send's flight is an OLDER statement — the 403 access_suspended stands: closed composer, paused status, draft kept, cutoff from the 403 body, focus on the banner", async () => {
    const list2 = deferred<unknown>();
    const laterLists = deferred<unknown>();
    const laterThreads = deferred<unknown>();
    const reads = listReads(list2, laterLists);
    threadReads(laterThreads);
    const send2 = deferred<unknown>();
    sendMessage.mockResolvedValueOnce({ status: "success", data: PERSISTED }).mockImplementationOnce(() => send2.promise);
    await render();

    // Send #1 → 201: the pane re-reads the list (read 2) and the thread; both in flight.
    await compose("Thank you!");
    await settle();
    expect(reads()).toBe(2);
    expect(persisted()).toHaveLength(2);

    // Send #2 while read 2 is still in flight.
    await compose("Second message.");
    await settle();
    expect(sendMessage).toHaveBeenCalledTimes(2);

    // The OLDER read resolves during send #2's flight: same row, fresh object, current.
    await act(async () => { list2.resolve({ status: "success", data: [withAccess(ROW_CURRENT)] }); });
    await settle();

    // The service answers send #2: PAUSED — the newest statement; its own re-reads (read 3, thread 2) are in flight.
    await act(async () => { send2.resolve(refusal403WithAccess("access_suspended", ROW_SUSPENDED)); });
    await settle();
    expect(reads()).toBe(3);
    expect(composer()!.value).toBe("Second message.");
    expect(composer()!.disabled).toBe(true);
    expect(banner()!.textContent).toContain(M.states.pausedTitle);
    expect(banner()!.getAttribute("role")).toBe("status");
    expect(cutoffLine()).toBeTruthy();
    expect(document.activeElement).toBe(banner());
    expect(persisted()).toHaveLength(2);
  });

  it("the refusal's OWN list re-read — landing AFTER it and saying current — still ends the pause: composer live with the draft, banner and cutoff gone (the fix-3 rule stands)", async () => {
    const list2 = deferred<unknown>();
    const laterLists = deferred<unknown>();
    const laterThreads = deferred<unknown>();
    const reads = listReads(list2, laterLists);
    threadReads(laterThreads);
    const send2 = deferred<unknown>();
    sendMessage.mockResolvedValueOnce({ status: "success", data: PERSISTED }).mockImplementationOnce(() => send2.promise);
    await render();
    await compose("Thank you!");
    await settle();
    await compose("Second message.");
    await settle();
    await act(async () => { list2.resolve({ status: "success", data: [withAccess(ROW_CURRENT)] }); });
    await settle();
    await act(async () => { send2.resolve(refusal403WithAccess("access_suspended", ROW_SUSPENDED)); });
    await settle();
    expect(composer()!.disabled).toBe(true);
    expect(reads()).toBe(3);

    // Now the refusal's own re-reads land: the pause was lifted meanwhile.
    await act(async () => {
      laterThreads.resolve({ status: "success", data: { messages: HISTORY, access: ROW_CURRENT } });
      laterLists.resolve({ status: "success", data: [withAccess(ROW_CURRENT)] });
    });
    await settle();
    await settle();
    expect(composer()!.disabled).toBe(false);
    expect(composer()!.value).toBe("Second message.");
    expect(composer()!.getAttribute("aria-describedby")).toBeNull();
    expect(text()).not.toContain(M.states.pausedTitle);
    expect(cutoffLine()).toBeNull();
    expect(rowAccess()).toBeNull();
  });
});

describe("MessagesView — a composer that closes under the parent's focus hands the keyboard to the banner (fix-5 / verifier round-4 F2)", () => {
  const search = () => document.body.querySelector(`input[aria-label="${M.search}"]`) as HTMLInputElement | null;

  it("REGRESSION (verify-4 §5.2 B): 409 (the keyboard returns to the composer) → the 409's list re-read returns the row REVOKED → composer closed, draft intact, mismatch still explained, focus on the revoked alert — not dropped on the body", async () => {
    let reads = 0;
    listConversations.mockImplementation(() => {
      reads += 1;
      return Promise.resolve({ status: "success", data: [withAccess(reads === 1 ? ROW_CURRENT : ROW_REVOKED)] });
    });
    sendMessage.mockResolvedValueOnce(MISMATCH);
    await render();
    await compose("Could we review Mia's reading goal this week?");
    await settle();
    expect(reads).toBe(2);
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Could we review Mia's reading goal this week?");
    expect(banner()!.textContent).toContain(M.states.revokedTitle);
    expect(banner()!.getAttribute("role")).toBe("alert");
    expect(text()).toContain(M.states.mismatchTitle);
    expect(document.activeElement).toBe(banner());
    expect(persisted()).toHaveLength(1);
  });

  it("while TYPING (no refusal held): an accepted send's list re-read returns the row EXPIRED → the composer closes under the keyboard and the banner takes the focus", async () => {
    let reads = 0;
    listConversations.mockImplementation(() => {
      reads += 1;
      return Promise.resolve({ status: "success", data: [withAccess(reads === 1 ? ROW_CURRENT : ROW_EXPIRED)] });
    });
    await render();
    type(composer()!, "Thank you!");
    act(() => composer()!.focus());
    expect(document.activeElement).toBe(composer());
    await act(async () => {
      composer()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    });
    await settle();
    // The 201 is rendered from the row the server returned; the re-read then closed the composer.
    expect(persisted()).toHaveLength(2);
    expect(composer()!.disabled).toBe(true);
    expect(banner()!.textContent).toContain(M.states.expiredTitle);
    expect(document.activeElement).toBe(banner());
  });

  it("control: the keyboard elsewhere (the search box) when the row ends → the composer closes and nothing is stolen; opening an ended thread moves no focus either", async () => {
    let reads = 0;
    listConversations.mockImplementation(() => {
      reads += 1;
      return Promise.resolve({ status: "success", data: [withAccess(reads === 1 ? ROW_CURRENT : ROW_EXPIRED)] });
    });
    await render();
    type(composer()!, "Thank you!");
    act(() => search()!.focus());
    expect(document.activeElement).toBe(search());
    await act(async () => {
      byText(M.send)!.click();
    });
    await settle();
    expect(composer()!.disabled).toBe(true);
    expect(banner()!.textContent).toContain(M.states.expiredTitle);
    expect(document.activeElement).toBe(search());

    // A fresh mount of an ended thread: no focus theft (A04).
    await act(async () => root!.unmount());
    root = null;
    container?.remove();
    listConversations.mockResolvedValue({ status: "success", data: [withAccess(ROW_EXPIRED)] });
    await render();
    expect(composer()!.disabled).toBe(true);
    expect(document.activeElement).toBe(document.body);
  });
});

/**
 * Fix round 6 (verifier round-5 F1): the failure banner's Retry sends what is
 * IN THE BOX — the words the failure arm put back there, as the parent has
 * since left them — never the snapshot the `failed` phase carried. An edit
 * is sent as edited; a deletion withdraws Retry; an untouched box is still
 * "the same text".
 */
const EDITED = "Thank you! Could we also review the reading goal?";
describe("MessagesView — Retry sends the box, not the failed snapshot (fix-6 / verifier round-5 F1)", () => {
  it("REGRESSION (verify-5 §5.2 C): the parent EDITS the restored draft, then presses Retry → the EDITED words are sent, once, and the box empties on the 201", async () => {
    sendMessage.mockRejectedValueOnce(new Error("network down"));
    await render();
    await compose("Thank you!");
    await settle();
    expect(text()).toContain(M.states.failedTitle);
    expect(composer()!.value).toBe("Thank you!");

    type(composer()!, EDITED);
    expect(text()).toContain(M.states.failedTitle); // words still in the box: Retry still offered
    sendMessage.mockResolvedValueOnce({ status: "success", data: { ...PERSISTED, body: EDITED } });
    await act(async () => { byText(M.states.retry)!.click(); });
    await settle();

    expect(sendMessage).toHaveBeenCalledTimes(2);
    expect(sendMessage.mock.calls[1][1]).toBe(EDITED);
    expect(composer()!.value).toBe("");
    expect(text()).not.toContain(M.states.failedTitle);
    expect(persisted()).toHaveLength(2);
    expect(persisted()[1].textContent).toContain(EDITED);
  });

  it("REGRESSION (verify-5 re-run probe E): the parent DELETES the restored draft → Retry is withdrawn with the words and nothing is sent; what is typed next is a new message", async () => {
    sendMessage.mockRejectedValueOnce(new Error("network down"));
    await render();
    await compose("Thank you!");
    await settle();
    expect(text()).toContain(M.states.failedTitle);
    expect(byText(M.states.retry)).not.toBeNull();

    type(composer()!, "");
    await settle();
    expect(composer()!.value).toBe("");
    expect(text()).not.toContain(M.states.failedTitle);
    expect(byText(M.states.retry)).toBeNull();
    expect(sendMessage).toHaveBeenCalledTimes(1);
    expect(persisted()).toHaveLength(1);

    // A fresh message from an emptied box goes out as itself.
    sendMessage.mockResolvedValueOnce({ status: "success", data: { ...PERSISTED, id: "m-3", body: "New words." } });
    await compose("New words.");
    await settle();
    expect(sendMessage).toHaveBeenCalledTimes(2);
    expect(sendMessage.mock.calls[1][1]).toBe("New words.");
    expect(persisted()).toHaveLength(2);
  });

  it("a Retry that fails again puts the EDITED words back in the box (nothing typed is lost on any outcome)", async () => {
    sendMessage.mockRejectedValueOnce(new Error("network down")).mockRejectedValueOnce(new Error("still down"));
    await render();
    await compose("Thank you!");
    await settle();
    type(composer()!, EDITED);
    await act(async () => { byText(M.states.retry)!.click(); });
    await settle();
    expect(sendMessage.mock.calls[1][1]).toBe(EDITED);
    expect(text()).toContain(M.states.failedTitle);
    expect(composer()!.value).toBe(EDITED);
    expect(document.activeElement).toBe(composer());
    expect(persisted()).toHaveLength(1);
  });

  it("409 (pinned to Mia) → transport failure → the parent EDITS the draft → Retry sends the EDITED words under Mia (the pin travels; the row's Theo never does)", async () => {
    relabelledCurrent();
    sendMessage.mockResolvedValueOnce(MISMATCH).mockResolvedValueOnce(TRANSPORT_FAILED).mockResolvedValueOnce(MISMATCH);
    await render();
    act(() => byText(M.scope.household)!.click());
    await settle();
    await compose("Could we review Mia's reading goal?");
    await settle();
    await act(async () => { byText(M.send)!.click(); });
    await settle();
    expect(text()).toContain(M.states.failedTitle);
    type(composer()!, "Could we review Mia's reading goal this week?");
    await act(async () => { byText(M.states.retry)!.click(); });
    await settle();
    expect(sendMessage).toHaveBeenCalledTimes(3);
    expect(sendMessage.mock.calls[2][1]).toBe("Could we review Mia's reading goal this week?");
    expect(intentsSent()).toEqual([MIA.id, MIA.id, MIA.id]);
    expect(text()).toContain(M.states.mismatchBody.replace("{child}", "Mia"));
    expect(composer()!.value).toBe("Could we review Mia's reading goal this week?");
    expect(persisted()).toHaveLength(1);
  });
});

/**
 * Fix round 6 (verifier round-5 F2): a transient block that LIFTS unmounts
 * the banner the 403 parked the keyboard on; the keyboard then goes to the
 * reopened composer holding the draft — unless the parent already moved it
 * elsewhere, in which case nothing is stolen.
 */
describe("MessagesView — a lifted block hands the keyboard to the reopened composer (fix-6 / verifier round-5 F2)", () => {
  const search = () => document.body.querySelector(`input[aria-label="${M.search}"]`) as HTMLInputElement | null;
  /** List read 1 on open (CURRENT); every later list read answered by `later`. */
  function lists(later: { promise: Promise<unknown> }) {
    let reads = 0;
    listConversations.mockImplementation(() => {
      reads += 1;
      return reads === 1 ? Promise.resolve({ status: "success", data: [withAccess(ROW_CURRENT)] }) : later.promise;
    });
    return () => reads;
  }
  /**
   * Thread read 1 on open (CURRENT); re-read N answered by the Nth deferred,
   * every further re-read (the reconcile read a newer disagreeing row issues)
   * by the LAST one; CURRENT at once when none is given.
   */
  function threads(...later: { promise: Promise<unknown> }[]) {
    let n = 0;
    listThread.mockImplementation(() => {
      n += 1;
      if (n === 1) return Promise.resolve({ status: "success", data: { messages: HISTORY, access: ROW_CURRENT } });
      const d = later[Math.min(n - 2, later.length - 1)];
      return d ? d.promise : Promise.resolve({ status: "success", data: { messages: HISTORY, access: ROW_CURRENT } });
    });
    return () => n;
  }

  it("REGRESSION (verify-5 §5.2 A): 403 access_suspended parks the keyboard on the paused banner → the refusal's own re-reads say CURRENT → composer live with the draft and the keyboard IN it, not on <body>", async () => {
    const laterList = deferred<unknown>();
    const thread2 = deferred<unknown>();
    lists(laterList);
    threads(thread2);
    sendMessage.mockResolvedValueOnce(refusal403WithAccess("access_suspended", ROW_SUSPENDED));
    await render();
    type(composer()!, "Second message.");
    act(() => composer()!.focus());
    await act(async () => { byText(M.send)!.click(); });
    await settle();
    expect(composer()!.disabled).toBe(true);
    expect(banner()!.textContent).toContain(M.states.pausedTitle);
    expect(document.activeElement).toBe(banner());

    await act(async () => {
      thread2.resolve({ status: "success", data: { messages: HISTORY, access: ROW_CURRENT } });
      laterList.resolve({ status: "success", data: [withAccess(ROW_CURRENT)] });
    });
    await settle();
    await settle();
    expect(composer()!.disabled).toBe(false);
    expect(composer()!.value).toBe("Second message.");
    expect(text()).not.toContain(M.states.pausedTitle);
    expect(document.activeElement).toBe(composer());
    expect(persisted()).toHaveLength(1);
  });

  it("control: the parent moved the keyboard to the search box while paused → the lift reopens the composer and steals nothing", async () => {
    const laterList = deferred<unknown>();
    const thread2 = deferred<unknown>();
    lists(laterList);
    threads(thread2);
    sendMessage.mockResolvedValueOnce(refusal403WithAccess("access_suspended", ROW_SUSPENDED));
    await render();
    type(composer()!, "Second message.");
    await act(async () => { byText(M.send)!.click(); });
    await settle();
    expect(document.activeElement).toBe(banner());
    act(() => search()!.focus());
    expect(document.activeElement).toBe(search());

    await act(async () => {
      thread2.resolve({ status: "success", data: { messages: HISTORY, access: ROW_CURRENT } });
      laterList.resolve({ status: "success", data: [withAccess(ROW_CURRENT)] });
    });
    await settle();
    await settle();
    expect(composer()!.disabled).toBe(false);
    expect(composer()!.value).toBe("Second message.");
    expect(document.activeElement).toBe(search());
  });

  it("the refusal's list re-read FAILS (list stale, block kept, keyboard on the banner) → the stale banner's Refresh returns CURRENT → composer live, keyboard in it", async () => {
    let reads = 0;
    listConversations.mockImplementation(() => {
      reads += 1;
      if (reads === 1) return Promise.resolve({ status: "success", data: [withAccess(ROW_CURRENT)] });
      if (reads === 2) return Promise.resolve(LIST_FAILED);
      return Promise.resolve({ status: "success", data: [withAccess(ROW_CURRENT)] });
    });
    threads();
    sendMessage.mockResolvedValueOnce(refusal403WithAccess("access_suspended", ROW_SUSPENDED));
    await render();
    type(composer()!, "Second message.");
    await act(async () => { byText(M.send)!.click(); });
    await settle();
    await settle();
    expect(reads).toBe(2);
    expect(composer()!.disabled).toBe(true);
    expect(banner()!.textContent).toContain(M.states.pausedTitle);
    expect(document.activeElement).toBe(banner());
    expect(text()).toContain(M.states.staleTitle);

    await act(async () => { byText(M.states.refresh)!.click(); });
    await settle();
    await settle();
    expect(reads).toBe(3);
    expect(composer()!.disabled).toBe(false);
    expect(composer()!.value).toBe("Second message.");
    expect(text()).not.toContain(M.states.pausedTitle);
    expect(document.activeElement).toBe(composer());
  });

  it("pinned variant (verify-5 §5.2 B, strengthened): 409 → 403 suspended → THREAD re-read SUSPENDED, then LIST CURRENT (keyboard on the ACCESS banner the input points at), then the reconcile read CURRENT → composer live, keyboard in it, mismatch alert back, next Send still Mia", async () => {
    const laterList = deferred<unknown>();
    const thread2 = deferred<unknown>();
    const thread3 = deferred<unknown>();
    const listReads = lists(laterList);
    const threadReads = threads(thread2, thread3);
    const send2 = deferred<unknown>();
    sendMessage.mockResolvedValueOnce(MISMATCH).mockImplementationOnce(() => send2.promise);
    await render();
    await compose("Could we review Mia's reading goal this week?");
    await settle();
    expect(text()).toContain(M.states.mismatchTitle);
    expect(listReads()).toBe(2);
    await act(async () => { byText(M.send)!.click(); });
    await settle();
    expect(intentsSent()).toEqual([MIA.id, MIA.id]);
    await act(async () => { send2.resolve(refusal403WithAccess("access_suspended", ROW_SUSPENDED)); });
    await settle();
    expect(composer()!.disabled).toBe(true);
    expect(document.activeElement).toBe(banner());
    expect(threadReads()).toBe(2);

    await act(async () => { thread2.resolve({ status: "success", data: { messages: HISTORY, access: ROW_SUSPENDED } }); });
    await settle();
    expect(composer()!.disabled).toBe(true);

    await act(async () => { laterList.resolve({ status: "success", data: [withAccess(ROW_CURRENT)] }); });
    await settle();
    await settle();
    // The refusal phase ended (pin restored); the held read still says paused, so the
    // composer is still closed and the keyboard sits on the ACCESS banner — the element
    // the input is described by — not on the mismatch alert.
    expect(composer()!.disabled).toBe(true);
    expect(text()).toContain(M.states.mismatchTitle);
    expect(banner()!.textContent).toContain(M.states.pausedTitle);
    expect(document.activeElement).toBe(banner());
    expect(threadReads()).toBeGreaterThanOrEqual(3);

    await act(async () => { thread3.resolve({ status: "success", data: { messages: HISTORY, access: ROW_CURRENT } }); });
    await settle();
    await settle();
    expect(composer()!.disabled).toBe(false);
    expect(composer()!.value).toBe("Could we review Mia's reading goal this week?");
    expect(composer()!.getAttribute("aria-describedby")).toBeNull();
    expect(text()).toContain(M.states.mismatchTitle);
    expect(document.activeElement).toBe(composer());

    sendMessage.mockResolvedValueOnce(MISMATCH);
    await act(async () => { byText(M.send)!.click(); });
    await settle();
    expect(intentsSent()).toEqual([MIA.id, MIA.id, MIA.id]);
    expect(persisted()).toHaveLength(1);
  });
});

/**
 * Fix round 7 (verifier round-6 F1, F2): the composer while a send is IN
 * FLIGHT, and the honesty of the "Not sent" banner's Retry once the READ
 * path has closed the composer beneath it.
 *
 * F1 — the pending bubble owns the words and the box is emptied for them,
 * but the box is now READ-ONLY (not disabled: it keeps the keyboard and its
 * name) until comms-svc answers, so nothing can be typed into it that the
 * answer's arm would then overwrite (a failure restores the failed words) or
 * ignore. Should an input event land in it regardless (a script-set value —
 * an extension, autofill — fires `input` on a read-only field too), what it
 * put there is kept on EVERY outcome: a failure puts the failed words back in
 * front of it, and Retry sends the box.
 *
 * F2 — a held `failed` (retryable) phase whose composer the read path has
 * since closed offers no Retry (a press could never send) and says so; the
 * phase — the words, the pin — is kept, and Refresh (which re-reads) stays.
 */
describe("MessagesView — the composer while a send is in flight (fix-7 / verifier round-6 F1)", () => {
  const FIRST_READ_FAILED = { status: "error", error: { code: "SVC_503", message: "comms request failed", ref: "AIVO-SVC-503" } };

  it("the box is read-only and aria-busy (never disabled) while the send is in flight; Enter sends nothing more; the 201 reopens it empty", async () => {
    const d = deferred<unknown>();
    sendMessage.mockReturnValueOnce(d.promise);
    await render();
    await compose("Thank you!");
    expect(pendingBubble()!.textContent).toContain("Thank you!");
    expect(composer()!.value).toBe("");
    expect(composer()!.readOnly).toBe(true);
    expect(composer()!.getAttribute("aria-busy")).toBe("true");
    expect(composer()!.disabled).toBe(false);
    expect(composer()!.getAttribute("aria-describedby")).toBeNull();
    expect(byText(M.send)!.disabled).toBe(true);
    act(() => { composer()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); });
    await settle();
    expect(sendMessage).toHaveBeenCalledTimes(1);

    await act(async () => { d.resolve({ status: "success", data: PERSISTED }); });
    await settle();
    expect(pendingBubble()).toBeNull();
    expect(persisted()).toHaveLength(2);
    expect(composer()!.value).toBe("");
    expect(composer()!.readOnly).toBe(false);
    expect(composer()!.getAttribute("aria-busy")).toBeNull();
    expect(byText(M.send)!.disabled).toBe(false);
  });

  it("a failure reopens the box (read-only lifted) with the failed words and the keyboard in it", async () => {
    const d = deferred<unknown>();
    sendMessage.mockReturnValueOnce(d.promise);
    await render();
    await compose("Thank you!");
    expect(composer()!.readOnly).toBe(true);
    await act(async () => { d.resolve(TRANSPORT_FAILED); });
    await settle();
    expect(text()).toContain(M.states.failedTitle);
    expect(composer()!.readOnly).toBe(false);
    expect(composer()!.getAttribute("aria-busy")).toBeNull();
    expect(composer()!.value).toBe("Thank you!");
    expect(document.activeElement).toBe(composer());
    expect(byText(M.states.retry)).not.toBeNull();
    expect(persisted()).toHaveLength(1);
  });

  it("REGRESSION (verify-6 probe I): words an input event lands in the read-only box during the flight survive a transport failure — the failed words go back IN FRONT of them, and Retry sends the box", async () => {
    const d = deferred<unknown>();
    sendMessage.mockReturnValueOnce(d.promise);
    await render();
    await compose("Thank you!");
    expect(composer()!.value).toBe("");
    type(composer()!, "Another thought.");
    expect(composer()!.value).toBe("Another thought.");
    // Still in flight: the bubble still owns the failed words, Send still held.
    expect(pendingBubble()!.textContent).toContain("Thank you!");
    expect(byText(M.send)!.disabled).toBe(true);

    await act(async () => { d.resolve(TRANSPORT_FAILED); });
    await settle();
    expect(text()).toContain(M.states.failedTitle);
    expect(persisted()).toHaveLength(1);
    // Nothing typed is lost — neither the failed words nor the new ones.
    expect(composer()!.value).toBe("Thank you! Another thought.");
    expect(document.activeElement).toBe(composer());

    sendMessage.mockResolvedValueOnce({ status: "success", data: { ...PERSISTED, body: "Thank you! Another thought." } });
    await act(async () => { byText(M.states.retry)!.click(); });
    await settle();
    expect(sendMessage).toHaveBeenCalledTimes(2);
    expect(sendMessage.mock.calls[1][1]).toBe("Thank you! Another thought.");
    expect(composer()!.value).toBe("");
    expect(persisted()).toHaveLength(2);
  });

  it("…and they survive the 201 too: the accepted words become the server's bubble, the box keeps what landed in it", async () => {
    const d = deferred<unknown>();
    sendMessage.mockReturnValueOnce(d.promise);
    await render();
    await compose("Thank you!");
    type(composer()!, "Another thought.");
    await act(async () => { d.resolve({ status: "success", data: PERSISTED }); });
    await settle();
    expect(pendingBubble()).toBeNull();
    expect(persisted()).toHaveLength(2);
    expect(persisted()[1].textContent).toContain("Thank you!");
    expect(composer()!.value).toBe("Another thought.");
    expect(composer()!.readOnly).toBe(false);
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });

  it("a 403 that closes the composer restores the words into the (then disabled) box the same way", async () => {
    const d = deferred<unknown>();
    sendMessage.mockReturnValueOnce(d.promise);
    await render();
    await compose("Thank you!");
    expect(composer()!.readOnly).toBe(true);
    await act(async () => { d.resolve(REVOKED); });
    await settle();
    await settle();
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.readOnly).toBe(false);
    expect(composer()!.value).toBe("Thank you!");
    expect(banner()!.textContent).toContain(M.states.revokedTitle);
    expect(document.activeElement).toBe(banner());
    expect(persisted()).toHaveLength(1);
  });

  describe("a held Retry beside a composer the read path has closed (fix-7 / verifier round-6 F2)", () => {
    /** First thread read fails (ErrorState with Try again); every later read answers `then`. */
    function firstReadFailsThen(then: ConversationAccess) {
      let reads = 0;
      listThread.mockImplementation(() => {
        reads += 1;
        return reads === 1
          ? Promise.resolve(FIRST_READ_FAILED)
          : Promise.resolve({ status: "success", data: { messages: HISTORY, access: then } });
      });
      return () => reads;
    }
    const tryAgain = () => byText(enMessages.common.actions.tryAgain);

    it("REGRESSION (verify-6 probe J): Try again returns the seat REVOKED → Retry is withdrawn, the failed banner says messaging is off (not 'retry when ready'), the draft stays, nothing is sent", async () => {
      firstReadFailsThen(ROW_REVOKED);
      sendMessage.mockResolvedValueOnce(TRANSPORT_FAILED);
      await render();
      expect(tryAgain()).not.toBeNull();
      await compose("Thank you!");
      await settle();
      expect(byText(M.states.retry)).not.toBeNull();
      expect(text()).toContain(M.states.failedBody);

      await act(async () => { tryAgain()!.click(); });
      await settle();
      await settle();
      expect(composer()!.disabled).toBe(true);
      expect(composer()!.value).toBe("Thank you!");
      expect(banner()!.getAttribute("role")).toBe("alert");
      expect(banner()!.textContent).toContain(M.states.revokedTitle);
      expect(document.body.querySelector('[data-history="cutoff"]')).not.toBeNull();
      // "Not sent" is still true and still said — without a control that cannot act.
      expect(text()).toContain(M.states.failedTitle);
      expect(text()).toContain(M.states.failedBodyClosed);
      expect(text()).not.toContain(M.states.failedBody);
      expect(byText(M.states.retry)).toBeNull();
      act(() => { composer()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); });
      await settle();
      expect(sendMessage).toHaveBeenCalledTimes(1);
      expect(persisted()).toHaveLength(1);
    });

    it("the same for a transient close (Try again returns SUSPENDED): paused status, no Retry, the words kept", async () => {
      firstReadFailsThen(ROW_SUSPENDED);
      sendMessage.mockResolvedValueOnce(TRANSPORT_FAILED);
      await render();
      await compose("Thank you!");
      await settle();
      expect(byText(M.states.retry)).not.toBeNull();
      await act(async () => { tryAgain()!.click(); });
      await settle();
      await settle();
      expect(composer()!.disabled).toBe(true);
      expect(composer()!.value).toBe("Thank you!");
      expect(banner()!.getAttribute("role")).toBe("status");
      expect(banner()!.textContent).toContain(M.states.pausedTitle);
      expect(text()).toContain(M.states.failedTitle);
      expect(text()).toContain(M.states.failedBodyClosed);
      expect(byText(M.states.retry)).toBeNull();
      expect(sendMessage).toHaveBeenCalledTimes(1);
    });

    it("control: a refusal repeating cannot fix keeps its Refresh while closed — Refresh re-reads, so it still acts", async () => {
      const reads = firstReadFailsThen(ROW_REVOKED);
      sendMessage.mockResolvedValueOnce(NOT_FOUND);
      await render();
      await compose("Thank you!");
      await settle();
      expect(byText(M.states.refresh)).not.toBeNull();
      await act(async () => { tryAgain()!.click(); });
      await settle();
      await settle();
      expect(composer()!.disabled).toBe(true);
      expect(text()).toContain(M.states.rejectedBody);
      const before = reads();
      const refresh = byText(M.states.refresh);
      expect(refresh).not.toBeNull();
      await act(async () => { refresh!.click(); });
      await settle();
      expect(reads()).toBeGreaterThan(before);
      expect(sendMessage).toHaveBeenCalledTimes(1);
    });

    it("control: the same failed phase over a LIVE composer keeps Retry, and Retry sends the box", async () => {
      firstReadFailsThen(ROW_CURRENT);
      sendMessage.mockResolvedValueOnce(TRANSPORT_FAILED).mockResolvedValueOnce({ status: "success", data: PERSISTED });
      await render();
      await compose("Thank you!");
      await settle();
      await act(async () => { tryAgain()!.click(); });
      await settle();
      await settle();
      expect(composer()!.disabled).toBe(false);
      expect(text()).toContain(M.states.failedBody);
      expect(text()).not.toContain(M.states.failedBodyClosed);
      await act(async () => { byText(M.states.retry)!.click(); });
      await settle();
      expect(sendMessage).toHaveBeenCalledTimes(2);
      expect(sendMessage.mock.calls[1][1]).toBe("Thank you!");
      expect(persisted()).toHaveLength(2);
    });
  });
});

/* ------------------------------------------------------------------------- */
/* Fix round 9 — verifier round-8 F1: a withheld history shows NO bubble      */
/* ------------------------------------------------------------------------- */

/** C02 withholds the history entirely when no trustworthy cutoff exists — for an end and for a pause alike. */
const ROW_REVOKED_WITHHELD = access("ended", "access_revoked", { historyWithheld: true });
const ROW_SUSPENDED_WITHHELD = access("suspended", "access_suspended", { historyWithheld: true });
const withheldNote = () => document.body.querySelector('[data-history="withheld"]') as HTMLElement | null;
function holdOnce<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((res) => { resolve = res; });
  return { promise, resolve };
}

describe("MessagesView — a withheld history renders NO bubble beneath the note (fix-9 / verifier round-8 F1)", () => {
  it("REGRESSION (verify-8 probe P3 twin): a row comms-svc returned on a 201 this session is not rendered once the deciding statement withholds the history — note, closed composer and draft stand; nothing else is shown as a message", async () => {
    sendMessage
      .mockResolvedValueOnce({ status: "success", data: PERSISTED })
      .mockResolvedValueOnce(refusal403WithAccess("access_revoked", ROW_REVOKED_WITHHELD));
    await render();
    await compose("Thank you!");
    await settle();
    expect(persisted()).toHaveLength(2);
    // The seat then ends WITHOUT a trustworthy cutoff: every later read returns no history and `historyWithheld`.
    listConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [withAccess(ROW_REVOKED_WITHHELD)] }));
    listThread.mockImplementation(() => Promise.resolve({ status: "success", data: { messages: [], access: ROW_REVOKED_WITHHELD } }));
    await compose("One more thing.");
    await settle();
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("One more thing.");
    expect(banner()!.getAttribute("role")).toBe("alert");
    expect(banner()!.textContent).toContain(M.states.revokedTitle);
    // fix-10 / verifier round-9 F1: the banner the composer points at makes no
    // promise about reading a history the note beneath says is not shown.
    expect(bannerBody()!.textContent).toBe(M.states.revokedBodyWithheld);
    expect(text()).not.toContain(M.states.revokedBody);
    const note = withheldNote();
    expect(note).not.toBeNull();
    expect(note!.getAttribute("role")).toBe("status");
    expect(note!.textContent).toContain(M.states.historyWithheldBody);
    expect(cutoffLine()).toBeNull();
    expect(text()).not.toContain(M.today);
    expect(text()).not.toContain(M.emptyTitle);
    // "its history isn't shown" — so nothing is: not the 201 row, not the pre-end history.
    expect(persisted()).toHaveLength(0);
    expect(text()).not.toContain("Thank you!");
    expect(text()).not.toContain("Mia read aloud for ten minutes today.");
    expect(pendingBubble()).toBeNull();
    expect(sendMessage).toHaveBeenCalledTimes(2);
    // Child + recipients stay explicit while nothing is shown.
    expect(composerContextRow().textContent).toContain(M.about.replace("{child}", "Mia"));
    expect(composerContextRow().textContent).toContain(entry("Ms. Rivera", "teacher"));
  });

  it("a 403 whose body WITHHOLDS while both re-reads FAIL: the transcript held through the failure is not rendered under the note either (stale banner still offered, draft kept)", async () => {
    let reads = 0;
    listConversations.mockImplementation(() => {
      reads += 1;
      return Promise.resolve(reads === 1 ? { status: "success", data: MIA_THREADS } : LIST_FAILED);
    });
    let threadReads = 0;
    listThread.mockImplementation(() => {
      threadReads += 1;
      return Promise.resolve(threadReads === 1 ? { status: "success", data: { messages: HISTORY, access: ROW_CURRENT } } : LIST_FAILED);
    });
    sendMessage.mockResolvedValueOnce(refusal403WithAccess("access_absent", ROW_ABSENT));
    await render();
    expect(persisted()).toHaveLength(1);
    await compose("Thank you!");
    await settle();
    expect(reads).toBeGreaterThan(1);
    expect(threadReads).toBeGreaterThan(1);
    expect(banner()!.textContent).toContain(M.states.expiredTitle);
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Thank you!");
    expect(withheldNote()).toBeTruthy();
    expect(cutoffLine()).toBeNull();
    expect(text()).toContain(M.states.staleTitle);
    // fix-10 / verifier round-9 F2: beside a CLOSED composer the transcript's
    // stale banner asks for the refresh alone — never "before replying". (The
    // list pane's own stale banner — the list re-read failed too — is the
    // list's; the thread pane is the access banner's parent.)
    const pane = banner()!.parentElement!;
    expect(pane.textContent).toContain(M.states.staleBodyClosed);
    expect(pane.textContent).not.toContain(M.states.staleBody);
    expect(byText(M.states.refresh)).toBeTruthy();
    // The held pre-end transcript is real, but the deciding statement withholds it: nothing shown as a message.
    expect(persisted()).toHaveLength(0);
    expect(text()).not.toContain("Mia read aloud for ten minutes today.");
    expect(text()).not.toContain(M.today);
  });

  it("a withheld PAUSE that lifts: nothing was thrown away, only not shown — the later current read brings the transcript (incl. this session's 201 row, deduped) back with a live composer", async () => {
    sendMessage
      .mockResolvedValueOnce({ status: "success", data: PERSISTED })
      .mockResolvedValueOnce(refusal403WithAccess("access_suspended", ROW_SUSPENDED_WITHHELD));
    await render();
    await compose("Thank you!");
    await settle();
    expect(persisted()).toHaveLength(2);
    // The refusal's own re-reads are held in flight: the 403 body decides meanwhile.
    const list = holdOnce<unknown>();
    const read = holdOnce<unknown>();
    listConversations.mockImplementationOnce(() => list.promise as Promise<never>);
    listThread.mockImplementationOnce(() => read.promise as Promise<never>);
    await compose("One more thing.");
    await settle();
    expect(banner()!.getAttribute("role")).toBe("status");
    expect(banner()!.textContent).toContain(M.states.pausedTitle);
    expect(composer()!.disabled).toBe(true);
    expect(withheldNote()).toBeTruthy();
    expect(cutoffLine()).toBeNull();
    expect(persisted()).toHaveLength(0);
    expect(text()).not.toContain("Thank you!");
    // The pause lifts: the list says current and the thread read returns the bounded history.
    await act(async () => {
      list.resolve({ status: "success", data: [withAccess(ROW_CURRENT)] });
      read.resolve({ status: "success", data: { messages: [...HISTORY, PERSISTED], access: ROW_CURRENT } });
    });
    await settle();
    expect(withheldNote()).toBeNull();
    expect(composer()!.disabled).toBe(false);
    expect(composer()!.value).toBe("One more thing.");
    expect(composer()!.getAttribute("aria-describedby")).toBeNull();
    expect(text()).not.toContain(M.states.pausedTitle);
    expect(persisted()).toHaveLength(2);
    expect(text()).toContain("Thank you!");
    expect(text()).toContain("Mia read aloud for ten minutes today.");
    expect(sendMessage).toHaveBeenCalledTimes(2);
  });

  it("control: a withheld read from the start (empty transcript) still renders the note alone; a current read renders every row", async () => {
    listConversations.mockResolvedValue({ status: "success", data: [withAccess(ROW_CURRENT)] });
    listThread.mockResolvedValue({ status: "success", data: { messages: [], access: ROW_ABSENT } });
    await render();
    expect(withheldNote()).toBeTruthy();
    expect(persisted()).toHaveLength(0);
    expect(text()).not.toContain(M.emptyTitle);
  });
});

/* ------------------------------------------------------------------------- */
/* Fix round 10 — verifier round-9 F1 / F2: the WORDS around a withheld       */
/* history make no promise the screen does not keep                          */
/* ------------------------------------------------------------------------- */

const ROW_PENDING_WITHHELD = access("pending", "access_pending", { historyWithheld: true });
/** The promise of readable history in the reviewed English copy — true beside a bounded transcript, false beside a withheld one. */
const PROMISES_READABLE_HISTORY = /you can (still )?read/i;

describe("MessagesView — withheld-aware copy: the access banner and the withheld note (fix-10 / verifier round-9 F1, F2)", () => {
  it("REGRESSION (verify-9 probe V2 twin): a PAUSE with no stamp — the paused status banner drops the 'you can read earlier messages' sentence and the note says the access was paused, never that it ended", async () => {
    listConversations.mockResolvedValue({ status: "success", data: [withAccess(ROW_SUSPENDED_WITHHELD)] });
    listThread.mockResolvedValue({ status: "success", data: { messages: [], access: ROW_SUSPENDED_WITHHELD } });
    await render();
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.placeholder).toBe(M.states.composerOff);
    const b = banner();
    expect(b!.getAttribute("role")).toBe("status");
    expect(b!.textContent).toContain(M.states.pausedTitle);
    expect(bannerBody()!.textContent).toBe(M.states.pausedBodyWithheld);
    expect(text()).not.toContain(M.states.pausedBody);
    expect(b!.textContent).not.toMatch(PROMISES_READABLE_HISTORY);
    const note = withheldNote();
    expect(note!.getAttribute("role")).toBe("status");
    expect(note!.textContent).toContain(M.states.historyWithheldTitle);
    expect(note!.textContent).toContain(M.states.historyWithheldBodyPaused);
    expect(text()).not.toContain(M.states.historyWithheldBody);
    expect(note!.textContent).not.toMatch(/\bended\b/i);
    expect(cutoffLine()).toBeNull();
    expect(persisted()).toHaveLength(0);
    expect(text()).not.toContain(M.today);
    expect(rowAccess()!.getAttribute("data-row-access")).toBe("paused");
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it("a waiting invitation with no stamp: pending status banner without the promise; the note names the invitation, never an end or a pause", async () => {
    listConversations.mockResolvedValue({ status: "success", data: [withAccess(ROW_PENDING_WITHHELD)] });
    listThread.mockResolvedValue({ status: "success", data: { messages: [], access: ROW_PENDING_WITHHELD } });
    await render();
    expect(composer()!.disabled).toBe(true);
    const b = banner();
    expect(b!.getAttribute("role")).toBe("status");
    expect(b!.textContent).toContain(M.states.pendingTitle);
    expect(bannerBody()!.textContent).toBe(M.states.pendingBodyWithheld);
    expect(text()).not.toContain(M.states.pendingBody);
    expect(b!.textContent).not.toMatch(PROMISES_READABLE_HISTORY);
    const note = withheldNote();
    expect(note!.textContent).toContain(M.states.historyWithheldBodyPending);
    expect(text()).not.toContain(M.states.historyWithheldBody);
    expect(text()).not.toContain(M.states.historyWithheldBodyPaused);
    expect(note!.textContent).not.toMatch(/\bended\b/i);
    expect(cutoffLine()).toBeNull();
    expect(rowAccess()!.getAttribute("data-row-access")).toBe("pending");
  });

  it("an untimed END (access_absent, the expired fallback's own case): expired alert without the promise; the note says the access ended", async () => {
    listConversations.mockResolvedValue({ status: "success", data: [withAccess(ROW_ABSENT)] });
    listThread.mockResolvedValue({ status: "success", data: { messages: [], access: ROW_ABSENT } });
    await render();
    const b = banner();
    expect(b!.getAttribute("role")).toBe("alert");
    expect(b!.textContent).toContain(M.states.expiredTitle);
    expect(bannerBody()!.textContent).toBe(M.states.expiredBodyWithheld);
    expect(text()).not.toContain(M.states.expiredBody);
    expect(text()).not.toContain(M.states.revokedTitle);
    expect(text()).not.toContain(M.states.revokedBodyWithheld);
    expect(b!.textContent).not.toMatch(PROMISES_READABLE_HISTORY);
    expect(withheldNote()!.textContent).toContain(M.states.historyWithheldBody);
    expect(text()).not.toContain(M.states.historyWithheldBodyPaused);
  });

  it("the withheld words follow the refused send's own 403 body while the re-reads are in flight: a pause it withholds → paused banner without the promise + the paused note; the lifted pause (a later current read) takes both away", async () => {
    sendMessage.mockResolvedValueOnce(refusal403WithAccess("access_suspended", ROW_SUSPENDED_WITHHELD));
    await render();
    // The refusal's own re-reads are held in flight: the 403 body decides meanwhile.
    const list = holdOnce<unknown>();
    const read = holdOnce<unknown>();
    listConversations.mockImplementationOnce(() => list.promise as Promise<never>);
    listThread.mockImplementationOnce(() => read.promise as Promise<never>);
    await compose("Thank you!");
    await settle();
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Thank you!");
    expect(bannerBody()!.textContent).toBe(M.states.pausedBodyWithheld);
    expect(text()).not.toContain(M.states.pausedBody);
    expect(withheldNote()!.textContent).toContain(M.states.historyWithheldBodyPaused);
    expect(text()).not.toContain(M.states.historyWithheldBody);
    // The pause lifts: the withheld words go with the note, the composer reopens with the draft.
    await act(async () => {
      list.resolve({ status: "success", data: [withAccess(ROW_CURRENT)] });
      read.resolve({ status: "success", data: { messages: HISTORY, access: ROW_CURRENT } });
    });
    await settle();
    expect(withheldNote()).toBeNull();
    expect(text()).not.toContain(M.states.pausedBodyWithheld);
    expect(text()).not.toContain(M.states.historyWithheldBodyPaused);
    expect(composer()!.disabled).toBe(false);
    expect(composer()!.value).toBe("Thank you!");
    expect(persisted()).toHaveLength(1);
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });

  it("control — a BOUNDED end keeps the promise it can keep: revoked alert with 'you can still read the history', the cutoff line, the transcript, and no withheld words anywhere", async () => {
    listConversations.mockResolvedValue({ status: "success", data: [withAccess(ROW_REVOKED)] });
    await render();
    expect(bannerBody()!.textContent).toBe(M.states.revokedBody);
    expect(banner()!.textContent).toMatch(PROMISES_READABLE_HISTORY);
    expect(withheldNote()).toBeNull();
    expect(cutoffLine()).not.toBeNull();
    expect(persisted()).toHaveLength(1);
  });

  it("control — the stale banner over a LIVE composer still says 'before replying'; once a 403 (bounded end) closes the composer under the same failed re-reads it asks for the refresh alone, and Refresh still re-reads", async () => {
    await render();
    // The send succeeds; the thread re-read that follows it fails → stale over a live composer.
    listThread.mockResolvedValue(LIST_FAILED);
    await compose("Thank you!");
    await settle();
    expect(composer()!.disabled).toBe(false);
    expect(text()).toContain(M.states.staleTitle);
    expect(text()).toContain(M.states.staleBody);
    expect(text()).not.toContain(M.states.staleBodyClosed);
    // A second send is refused with a BOUNDED end; the thread re-read after it fails too, so the
    // transcript's stale banner stays — beside a closed composer now. (The list re-read succeeds:
    // the list pane's own stale banner is the list's, not this composer's.)
    sendMessage.mockResolvedValueOnce(refusal403WithAccess("access_revoked", ROW_REVOKED));
    await compose("One more thing.");
    await settle();
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("One more thing.");
    expect(bannerBody()!.textContent).toBe(M.states.revokedBody);
    expect(cutoffLine()).not.toBeNull();
    expect(text()).toContain(M.states.staleTitle);
    expect(text()).toContain(M.states.staleBodyClosed);
    expect(text()).not.toContain(M.states.staleBody);
    // Refresh re-reads regardless of the block.
    const before = listThread.mock.calls.length;
    await act(async () => { byText(M.states.refresh)!.click(); });
    await settle();
    expect(listThread.mock.calls.length).toBeGreaterThan(before);
    expect(composer()!.disabled).toBe(true);
    expect(sendMessage).toHaveBeenCalledTimes(2);
  });
});

/* ------------------------------------------------------------------------- */
/* Fix round 11 — verifier round-10 F1: the access banner and the withheld    */
/* note are picked from the SAME reason, so a read and a refusal that        */
/* disagree can never name an end and a pause for one seat in one render    */
/* ------------------------------------------------------------------------- */

/**
 * The race: the first transcript read is slow; the parent types and sends
 * before it lands; the read arrives mid-flight saying the seat is PAUSED with
 * no stamp (withheld — every thread of a paused caseload); then the send is
 * answered. Returns the deferred send so each case decides what it says.
 */
async function raceIntoWithheldRead(readAccess: ConversationAccess) {
  const read = deferred<unknown>();
  listThread.mockImplementationOnce(() => read.promise as Promise<never>);
  const sendD = deferred<unknown>();
  sendMessage.mockImplementationOnce(() => sendD.promise as Promise<never>);
  await render();
  expect(composer()!.disabled).toBe(false);
  type(composer()!, "Hi there");
  await act(async () => { byText(M.send)!.click(); });
  await settle();
  expect(pendingBubble()).not.toBeNull();
  await act(async () => { read.resolve({ status: "success", data: { messages: [], access: readAccess } }); });
  await settle();
  expect(composer()!.disabled).toBe(true);
  return sendD;
}
/** Hold the refusal's own re-reads (list + thread) in flight. */
function holdRefusalReReads() {
  const list = holdOnce<unknown>();
  const thread = holdOnce<unknown>();
  listConversations.mockImplementationOnce(() => list.promise as Promise<never>);
  listThread.mockImplementationOnce(() => thread.promise as Promise<never>);
  return { list, thread };
}

describe("MessagesView — the banner and the withheld note name ONE fact (fix-11 / verifier round-10 F1)", () => {
  it("REGRESSION (verify-10 probe X1 twin): a read that turns PAUSED-withheld mid-flight, answered by a 403 END (access_absent, withheld), re-reads in flight — the expired alert sits over the END note, never the paused one", async () => {
    const sendD = await raceIntoWithheldRead(ROW_SUSPENDED_WITHHELD);
    // Consistent so far: the read path closed the composer as paused, the note says paused.
    expect(banner()!.textContent).toContain(M.states.pausedTitle);
    expect(withheldNote()!.textContent).toContain(M.states.historyWithheldBodyPaused);
    holdRefusalReReads();
    await act(async () => { sendD.resolve(refusal403WithAccess("access_absent", ROW_ABSENT)); });
    await settle();
    // The refusal decides the composer and the banner: an END (the expired fallback), alert.
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Hi there");
    expect(pendingBubble()).toBeNull();
    expect(persisted()).toHaveLength(0);
    expect(cutoffLine()).toBeNull();
    const b = banner();
    expect(b!.getAttribute("role")).toBe("alert");
    expect(b!.textContent).toContain(M.states.expiredTitle);
    expect(bannerBody()!.textContent).toBe(M.states.expiredBodyWithheld);
    expect(text()).not.toContain(M.states.pausedTitle);
    // …and the note follows the SAME reason: the end, not the pause the older read named.
    const note = withheldNote();
    expect(note!.getAttribute("role")).toBe("status");
    expect(note!.textContent).toContain(M.states.historyWithheldBody);
    expect(note!.textContent).not.toContain(M.states.historyWithheldBodyPaused);
    expect(text()).not.toContain(M.states.historyWithheldBodyPending);
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });

  it("REGRESSION (verify-10 probe X2 + X4 twins): the same race whose re-reads FAIL — the pair stands consistent under staleBodyClosed; a Refresh that brings the end keeps it consistent and the row records it", async () => {
    const sendD = await raceIntoWithheldRead(ROW_SUSPENDED_WITHHELD);
    const holds = holdRefusalReReads();
    await act(async () => { sendD.resolve(refusal403WithAccess("access_absent", ROW_ABSENT)); });
    await settle();
    await act(async () => { holds.list.resolve(LIST_FAILED); holds.thread.resolve(LIST_FAILED); });
    await settle();
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Hi there");
    expect(text()).toContain(M.states.staleTitle);
    expect(text()).toContain(M.states.staleBodyClosed);
    expect(banner()!.getAttribute("role")).toBe("alert");
    expect(bannerBody()!.textContent).toBe(M.states.expiredBodyWithheld);
    expect(withheldNote()!.textContent).toContain(M.states.historyWithheldBody);
    expect(withheldNote()!.textContent).not.toContain(M.states.historyWithheldBodyPaused);
    expect(persisted()).toHaveLength(0);
    expect(cutoffLine()).toBeNull();
    // Refresh: the list and the read now say the same end the refusal said.
    listConversations.mockResolvedValue({ status: "success", data: [withAccess(ROW_ABSENT)] });
    listThread.mockResolvedValue({ status: "success", data: { messages: [], access: ROW_ABSENT } });
    await act(async () => { byText(M.states.refresh)!.click(); });
    await settle();
    expect(bannerBody()!.textContent).toBe(M.states.expiredBodyWithheld);
    expect(withheldNote()!.textContent).toContain(M.states.historyWithheldBody);
    expect(withheldNote()!.textContent).not.toContain(M.states.historyWithheldBodyPaused);
    expect(rowAccess()!.getAttribute("data-row-access")).toBe("expired");
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Hi there");
  });

  it("the reverse race: a read that turns END-withheld mid-flight (access_absent), answered by a 403 PAUSE (withheld) — the paused status banner sits over the PAUSED note, nothing says the access ended", async () => {
    const sendD = await raceIntoWithheldRead(ROW_ABSENT);
    expect(banner()!.textContent).toContain(M.states.expiredTitle);
    expect(withheldNote()!.textContent).toContain(M.states.historyWithheldBody);
    holdRefusalReReads();
    await act(async () => { sendD.resolve(refusal403WithAccess("access_suspended", ROW_SUSPENDED_WITHHELD)); });
    await settle();
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Hi there");
    const b = banner();
    expect(b!.getAttribute("role")).toBe("status");
    expect(b!.textContent).toContain(M.states.pausedTitle);
    expect(bannerBody()!.textContent).toBe(M.states.pausedBodyWithheld);
    expect(text()).not.toContain(M.states.expiredTitle);
    const note = withheldNote();
    expect(note!.textContent).toContain(M.states.historyWithheldBodyPaused);
    expect(note!.textContent).not.toContain(M.states.historyWithheldBody);
    expect(note!.textContent).not.toMatch(/\bended\b/i);
    expect(persisted()).toHaveLength(0);
    expect(cutoffLine()).toBeNull();
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });

  it("control (verify-10 probe X3 twin): the race answered by a PAUSE agrees with the paused read — status banner and paused note; and a lifted pause (current re-reads) takes both away with the draft kept", async () => {
    const sendD = await raceIntoWithheldRead(ROW_SUSPENDED_WITHHELD);
    const holds = holdRefusalReReads();
    await act(async () => { sendD.resolve(refusal403WithAccess("access_suspended", ROW_SUSPENDED_WITHHELD)); });
    await settle();
    expect(banner()!.getAttribute("role")).toBe("status");
    expect(bannerBody()!.textContent).toBe(M.states.pausedBodyWithheld);
    expect(withheldNote()!.textContent).toContain(M.states.historyWithheldBodyPaused);
    expect(withheldNote()!.textContent).not.toMatch(/\bended\b/i);
    expect(text()).not.toContain(M.states.expiredTitle);
    await act(async () => {
      holds.list.resolve({ status: "success", data: [withAccess(ROW_CURRENT)] });
      holds.thread.resolve({ status: "success", data: { messages: HISTORY, access: ROW_CURRENT } });
    });
    await settle();
    expect(withheldNote()).toBeNull();
    expect(composer()!.disabled).toBe(false);
    expect(composer()!.value).toBe("Hi there");
    expect(persisted()).toHaveLength(1);
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });
});

describe("MessagesView — the withheld note under a not-permitted banner claims no end (fix-12 / verifier round-11 F1)", () => {
  it("REGRESSION (verify-11 probe Y1 twin): a PAUSED-withheld read mid-flight answered by 403 messaging_not_permitted (a CURRENT seat on the body), re-reads in flight — the not-permitted alert sits over the NEUTRAL note: no end, no pause, no invitation", async () => {
    const sendD = await raceIntoWithheldRead(ROW_SUSPENDED_WITHHELD);
    // Consistent so far: the read path closed the composer as paused, the note says paused.
    expect(banner()!.textContent).toContain(M.states.pausedTitle);
    expect(withheldNote()!.textContent).toContain(M.states.historyWithheldBodyPaused);
    holdRefusalReReads();
    await act(async () => { sendD.resolve(refusal403WithAccess("messaging_not_permitted", ROW_CURRENT)); });
    await settle();
    // The refusal decides the composer and the banner: a current seat without the messaging action, alert.
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Hi there");
    expect(pendingBubble()).toBeNull();
    expect(persisted()).toHaveLength(0);
    expect(cutoffLine()).toBeNull();
    const b = banner();
    expect(b!.getAttribute("role")).toBe("alert");
    expect(b!.textContent).toContain(M.states.notPermittedTitle);
    expect(bannerBody()!.textContent).toBe(M.states.notPermittedBodyWithheld);
    expect(text()).not.toContain(M.states.pausedTitle);
    // The note is still owed (the older read withheld the history), but the newest statement called the seat
    // CURRENT: the note claims neither the end the fix-11 fallback said, nor the pause the older read named.
    const note = withheldNote();
    expect(note).not.toBeNull();
    expect(note!.getAttribute("role")).toBe("status");
    expect(note!.textContent).toContain(M.states.historyWithheldTitle);
    expect(note!.textContent).toContain(M.states.historyWithheldBodyUnconfirmed);
    expect(note!.textContent).not.toContain(M.states.historyWithheldBody);
    expect(note!.textContent).not.toContain(M.states.historyWithheldBodyPaused);
    expect(note!.textContent).not.toContain(M.states.historyWithheldBodyPending);
    expect(note!.textContent).not.toMatch(/\bended\b|\bpaused\b|\binvitation\b/i);
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });

  it("the same race whose re-reads FAIL: the neutral note stands under staleBodyClosed; a Refresh that lands current takes the note away, shows the transcript, and keeps the composer closed with the bounded not-permitted copy", async () => {
    const sendD = await raceIntoWithheldRead(ROW_SUSPENDED_WITHHELD);
    const holds = holdRefusalReReads();
    await act(async () => { sendD.resolve(refusal403WithAccess("messaging_not_permitted", ROW_CURRENT)); });
    await settle();
    await act(async () => { holds.list.resolve(LIST_FAILED); holds.thread.resolve(LIST_FAILED); });
    await settle();
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Hi there");
    expect(text()).toContain(M.states.staleTitle);
    expect(text()).toContain(M.states.staleBodyClosed);
    expect(banner()!.getAttribute("role")).toBe("alert");
    expect(bannerBody()!.textContent).toBe(M.states.notPermittedBodyWithheld);
    expect(withheldNote()!.textContent).toContain(M.states.historyWithheldBodyUnconfirmed);
    expect(withheldNote()!.textContent).not.toMatch(/\bended\b/i);
    expect(persisted()).toHaveLength(0);
    expect(cutoffLine()).toBeNull();
    // Refresh: the list and the read say current with the transcript — the note goes, the bounded copy returns.
    listConversations.mockResolvedValue({ status: "success", data: [withAccess(ROW_CURRENT)] });
    listThread.mockResolvedValue({ status: "success", data: { messages: HISTORY, access: ROW_CURRENT } });
    await act(async () => { byText(M.states.refresh)!.click(); });
    await settle();
    expect(withheldNote()).toBeNull();
    expect(persisted()).toHaveLength(1);
    expect(cutoffLine()).toBeNull();
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Hi there");
    expect(bannerBody()!.textContent).toBe(M.states.notPermittedBody);
    expect(rowAccess()).toBeNull();
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });
});

/* ------------------------------------------------------------------------- */
/* Fix round 13 — verifier round-12 F1: a transient / not-permitted refusal  */
/* is SUPERSEDED by a later server statement that the seat ENDED             */
/* ------------------------------------------------------------------------- */

/** A pause with a stamp distinct from the END's, so the cutoff line proves WHOSE instant it prints. */
const PAUSED_SINCE = "2026-09-21T10:00:00.000Z";
const END_AT = "2026-09-21T11:30:00.000Z";
const PAUSED_STAMPED = access("suspended", "access_suspended", { visibleThrough: PAUSED_SINCE });
const PENDING_STAMPED = access("pending", "access_pending", { visibleThrough: PAUSED_SINCE });
const REVOKED_LATER = access("ended", "access_revoked", { endedAt: END_AT, visibleThrough: END_AT });
const EXPIRED_LATER = access("ended", "access_expired", { endedAt: END_AT, visibleThrough: END_AT });
const listPane = () => document.body.querySelector(`[aria-label="${M.scope.listLabel}"]`) as HTMLElement;
const buttonIn = (scope: ParentNode, label: string) =>
  ([...scope.querySelectorAll("button")] as HTMLButtonElement[]).find((b) => (b.textContent ?? "").trim() === label) ?? null;

/** Type + Send; the send is refused with `code` and the 403 body's own `access`; the refusal's re-reads answer as given. */
async function refuseThen(code: string, body: ConversationAccess, reReads: { list: unknown; thread: unknown }) {
  listConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [withAccess(ROW_CURRENT)] }));
  listThread.mockImplementation(() => Promise.resolve({ status: "success", data: { messages: HISTORY, access: ROW_CURRENT } }));
  await render();
  expect(composer()!.disabled).toBe(false);
  type(composer()!, "Hi there");
  sendMessage.mockResolvedValueOnce(refusal403WithAccess(code, body));
  listConversations.mockImplementationOnce(() => Promise.resolve(reReads.list));
  listThread.mockImplementationOnce(() => Promise.resolve(reReads.thread));
  await act(async () => { byText(M.send)!.click(); });
  await settle();
  expect(sendMessage).toHaveBeenCalledTimes(1);
  expect(composer()!.disabled).toBe(true);
  expect(composer()!.value).toBe("Hi there");
}

/** Everything the pane must say once the server has stated a REVOKED end for this seat. */
function expectRevokedEndStands() {
  const b = banner();
  expect(b).not.toBeNull();
  expect(b!.getAttribute("role")).toBe("alert");
  expect(bannerTitle()!.textContent).toBe(M.states.revokedTitle);
  expect(bannerBody()!.textContent).toBe(M.states.revokedBody);
  expect(text()).not.toContain(M.states.pausedTitle);
  expect(text()).not.toContain(M.states.pendingTitle);
  expect(text()).not.toContain(M.states.notPermittedTitle);
  expect(text()).not.toMatch(/until it.s restored|until it is\b/i);
  expect(rowAccess()!.getAttribute("data-row-access")).toBe("revoked");
  // The cutoff line prints the END's own instant, never the pause's stamp.
  expect(cutoffLine()!.textContent).toContain(formatDateTime(END_AT, "en"));
  expect(cutoffLine()!.textContent).not.toContain(formatDateTime(PAUSED_SINCE, "en"));
  expect(withheldNote()).toBeNull();
  expect(persisted()).toHaveLength(1);
  expect(composer()!.disabled).toBe(true);
  expect(composer()!.value).toBe("Hi there");
  expect(composer()!.getAttribute("aria-describedby")).toBe(b!.id);
  expect(sendMessage).toHaveBeenCalledTimes(1);
}

describe("MessagesView — a later END supersedes a transient / not-permitted refusal (fix-13 / verifier round-12 F1)", () => {
  it("REGRESSION (verify-12 probe Z1 twin): 403 access_suspended, re-reads FAIL, then the list's Refresh lands ended/access_revoked — the pane says revoked (alert) beside the revoked row, the cutoff is the END's, the keyboard stays on the banner, the draft stays", async () => {
    await refuseThen("access_suspended", PAUSED_STAMPED, { list: LIST_FAILED, thread: LIST_FAILED });
    // Nothing newer has arrived: the pause (the refusal) stands, consistently.
    expect(banner()!.getAttribute("role")).toBe("status");
    expect(bannerTitle()!.textContent).toBe(M.states.pausedTitle);
    expect(cutoffLine()!.textContent).toContain(formatDateTime(PAUSED_SINCE, "en"));
    expect(document.activeElement).toBe(banner());
    // The family or the school ends the relationship; the parent presses the LIST pane's Refresh.
    listConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [withAccess(REVOKED_LATER)] }));
    listThread.mockImplementation(() => Promise.resolve({ status: "success", data: { messages: HISTORY, access: REVOKED_LATER } }));
    await act(async () => { buttonIn(listPane(), M.states.refresh)!.click(); });
    await settle();
    expectRevokedEndStands();
    // The keyboard was parked on the banner by the refusal and stays on that same element.
    expect(document.activeElement).toBe(banner());
    // The END is immutable: a later list read that says current changes nothing.
    listConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [withAccess(ROW_CURRENT)] }));
    await act(async () => { buttonIn(listPane(), M.states.refresh)?.click(); });
    await settle();
    expect(banner()!.getAttribute("role")).toBe("alert");
    expect(bannerTitle()!.textContent).toBe(M.states.revokedTitle);
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Hi there");
  });

  it("REGRESSION (verify-12 probe Z2 twin): the refusal's OWN re-reads land ended/access_revoked (the seat ended between the send's policy read and the re-read) — the newer statement is an END and decides the banner", async () => {
    await refuseThen("access_suspended", PAUSED_STAMPED, {
      list: { status: "success", data: [withAccess(REVOKED_LATER)] },
      thread: { status: "success", data: { messages: HISTORY, access: REVOKED_LATER } },
    });
    expectRevokedEndStands();
    expect(document.activeElement).toBe(banner());
  });

  it("REGRESSION (verify-12 probe Z3 twin): 403 access_pending whose re-reads land ended/access_absent WITHHELD — the expired alert (withheld body) over the END note; never 'your invitation is still waiting' nor '…when your invitation began'", async () => {
    await refuseThen("access_pending", PENDING_STAMPED, {
      list: { status: "success", data: [withAccess(ROW_ABSENT)] },
      thread: { status: "success", data: { messages: [], access: ROW_ABSENT } },
    });
    const b = banner();
    expect(b!.getAttribute("role")).toBe("alert");
    expect(bannerTitle()!.textContent).toBe(M.states.expiredTitle);
    expect(bannerBody()!.textContent).toBe(M.states.expiredBodyWithheld);
    expect(text()).not.toContain(M.states.pendingTitle);
    expect(text()).not.toContain(M.states.pendingBodyWithheld);
    expect(text()).not.toContain(M.states.revokedTitle);
    const note = withheldNote();
    expect(note).not.toBeNull();
    expect(note!.textContent).toContain(M.states.historyWithheldBody);
    expect(note!.textContent).not.toContain(M.states.historyWithheldBodyPending);
    expect(note!.textContent).not.toMatch(/invitation/i);
    expect(rowAccess()!.getAttribute("data-row-access")).toBe("expired");
    expect(persisted()).toHaveLength(0);
    expect(cutoffLine()).toBeNull();
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Hi there");
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });

  it("a held 403 messaging_not_permitted is superseded the same way: the thread read alone (the list re-read FAILED) lands ended/access_expired → expired alert, cutoff from the read, the closed box explained by the end", async () => {
    await refuseThen("messaging_not_permitted", ROW_CURRENT, { list: LIST_FAILED, thread: LIST_FAILED });
    expect(banner()!.getAttribute("role")).toBe("alert");
    expect(bannerTitle()!.textContent).toBe(M.states.notPermittedTitle);
    expect(cutoffLine()).toBeNull();
    // The transcript's Refresh (the list stays stale, saying current): the READ says the seat expired.
    listThread.mockImplementation(() => Promise.resolve({ status: "success", data: { messages: HISTORY, access: EXPIRED_LATER } }));
    const threadPane = banner()!.parentElement!;
    await act(async () => { buttonIn(threadPane, M.states.refresh)!.click(); });
    await settle();
    expect(banner()!.getAttribute("role")).toBe("alert");
    expect(bannerTitle()!.textContent).toBe(M.states.expiredTitle);
    expect(bannerBody()!.textContent).toBe(M.states.expiredBody);
    expect(text()).not.toContain(M.states.notPermittedTitle);
    expect(text()).not.toContain(M.states.revokedTitle);
    expect(cutoffLine()!.textContent).toContain(formatDateTime(END_AT, "en"));
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Hi there");
    expect(persisted()).toHaveLength(1);
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });

  it("the 409 pin survives the supersession: 409 (pinned to Mia) → 403 access_suspended → the re-reads land ended/access_revoked → revoked alert replaces the paused status, the mismatch banner stays hidden behind the closed box, Enter and click send nothing, the draft stays", async () => {
    const DRAFT = "Could we review Mia's reading goal this week?";
    let householdReads = 0;
    listConversations.mockImplementation((learnerId?: string) => {
      if (learnerId) return Promise.resolve({ status: "success", data: [withAccess(ROW_CURRENT)] });
      householdReads += 1;
      // Read 1 labels the thread Mia's and current; every later read: Theo's — and, from the third, ENDED.
      const a = householdReads >= 3 ? REVOKED_LATER : ROW_CURRENT;
      return Promise.resolve({ status: "success", data: [{ ...withAccess(a), learnerId: householdReads === 1 ? MIA.id : THEO.id }] });
    });
    listThread.mockImplementation(() => Promise.resolve({ status: "success", data: { messages: HISTORY, access: ROW_CURRENT } }));
    sendMessage
      .mockResolvedValueOnce(MISMATCH)
      .mockResolvedValueOnce(refusal403WithAccess("access_suspended", PAUSED_STAMPED));
    await render();
    act(() => byText(M.scope.household)!.click());
    await settle();
    await compose(DRAFT);
    await settle();
    expect(text()).toContain(M.states.mismatchBody.replace("{child}", "Mia"));
    expect(intentsSent()).toEqual([MIA.id]);
    // The pause refusal; its own list re-read (the third household read) lands the END.
    await act(async () => { byText(M.send)!.click(); });
    await settle();
    expect(intentsSent()).toEqual([MIA.id, MIA.id]);
    expect(banner()!.getAttribute("role")).toBe("alert");
    expect(bannerTitle()!.textContent).toBe(M.states.revokedTitle);
    expect(text()).not.toContain(M.states.pausedTitle);
    expect(text()).not.toContain(M.states.mismatchTitle);
    expect(rowAccess()!.getAttribute("data-row-access")).toBe("revoked");
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe(DRAFT);
    await pressEnter();
    await act(async () => { byText(M.send)!.click(); });
    await settle();
    expect(sendMessage).toHaveBeenCalledTimes(2);
    expect(persisted()).toHaveLength(1);
    expect(pendingBubble()).toBeNull();
  });

  it("control — the reverse race still stands (an access_absent read OLDER than a pause refusal does not supersede it), and a transient refusal whose re-reads land the SAME pause keeps the pause", async () => {
    // Older absence, newer pause: the pause is the newer statement (fix-11 rule unchanged).
    const sendD = await raceIntoWithheldRead(ROW_ABSENT);
    holdRefusalReReads();
    await act(async () => { sendD.resolve(refusal403WithAccess("access_suspended", ROW_SUSPENDED_WITHHELD)); });
    await settle();
    expect(banner()!.getAttribute("role")).toBe("status");
    expect(bannerTitle()!.textContent).toBe(M.states.pausedTitle);
    expect(withheldNote()!.textContent).toContain(M.states.historyWithheldBodyPaused);
    act(() => root!.unmount());
    root = null;
    container?.remove();
    container = null;
    vi.clearAllMocks();
    sendMessage.mockReset();
    listConversations.mockReset();
    listThread.mockReset();
    // The same pause on the re-reads: nothing ended, the pause (status) stands with its own stamp.
    await refuseThen("access_suspended", PAUSED_STAMPED, {
      list: { status: "success", data: [withAccess(PAUSED_STAMPED)] },
      thread: { status: "success", data: { messages: HISTORY, access: PAUSED_STAMPED } },
    });
    expect(banner()!.getAttribute("role")).toBe("status");
    expect(bannerTitle()!.textContent).toBe(M.states.pausedTitle);
    expect(rowAccess()!.getAttribute("data-row-access")).toBe("paused");
    expect(cutoffLine()!.textContent).toContain(formatDateTime(PAUSED_SINCE, "en"));
    expect(text()).not.toContain(M.states.revokedTitle);
    expect(text()).not.toContain(M.states.expiredTitle);
  });
});

// ── fix-14 (verifier round-13 F1, F2) ────────────────────────────────────────
const PAUSED_LATER = access("suspended", "access_suspended", { visibleThrough: END_AT });
const PENDING_LATER = access("pending", "access_pending", { visibleThrough: END_AT });
const searchBox = () => document.body.querySelector(`input[aria-label="${M.search}"]`) as HTMLInputElement;

/** Type + Send refused with `code` and the 403 body's own `access`; the refusal's re-reads are DEFERRED (the 403 lands first). */
async function refuseDeferred(code: string, body: ConversationAccess) {
  listConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [withAccess(ROW_CURRENT)] }));
  listThread.mockImplementation(() => Promise.resolve({ status: "success", data: { messages: HISTORY, access: ROW_CURRENT } }));
  await render();
  type(composer()!, "Hi there");
  sendMessage.mockResolvedValueOnce(refusal403WithAccess(code, body));
  const list = deferred<unknown>();
  const thread = deferred<unknown>();
  listConversations.mockImplementationOnce(() => list.promise);
  listThread.mockImplementationOnce(() => thread.promise);
  await act(async () => { byText(M.send)!.click(); });
  await settle();
  expect(sendMessage).toHaveBeenCalledTimes(1);
  expect(composer()!.disabled).toBe(true);
  // The refusal itself parked the keyboard on the banner (the tabled rule) — once.
  expect(document.activeElement).toBe(banner());
  return { list, thread };
}

/** Everything the pane must say once the newest read-path statement is a PAUSE stamped at END_AT (`rowToo`: the list row carries it as well). */
function expectPausedStands(rowToo = true) {
  const b = banner();
  expect(b).not.toBeNull();
  expect(b!.getAttribute("role")).toBe("status");
  expect(bannerTitle()!.textContent).toBe(M.states.pausedTitle);
  expect(bannerBody()!.textContent).toBe(M.states.pausedBody);
  expect(text()).not.toContain(M.states.pendingTitle);
  expect(text()).not.toContain(M.states.pendingBody);
  expect(text()).not.toContain(M.states.revokedTitle);
  expect(text()).not.toContain(M.states.expiredTitle);
  if (rowToo) expect(rowAccess()!.getAttribute("data-row-access")).toBe("paused");
  expect(cutoffLine()!.textContent).toContain(formatDateTime(END_AT, "en"));
  expect(cutoffLine()!.textContent).not.toContain(formatDateTime(PAUSED_SINCE, "en"));
  expect(withheldNote()).toBeNull();
  expect(persisted()).toHaveLength(1);
  expect(composer()!.disabled).toBe(true);
  expect(composer()!.value).toBe("Hi there");
  expect(composer()!.getAttribute("aria-describedby")).toBe(b!.id);
  expect(sendMessage).toHaveBeenCalledTimes(1);
}

/** The list pane's Refresh lands the row current and the thread re-read (the row now disagrees with the paused read) current: the pause lifts. */
async function refreshLandsCurrent() {
  listConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [withAccess(ROW_CURRENT)] }));
  listThread.mockImplementation(() => Promise.resolve({ status: "success", data: { messages: HISTORY, access: ROW_CURRENT } }));
  await act(async () => { buttonIn(listPane(), M.states.refresh)!.click(); });
  await settle();
  expect(banner()).toBeNull();
  expect(composer()!.disabled).toBe(false);
  expect(composer()!.value).toBe("Hi there");
  expect(cutoffLine()).toBeNull();
  expect(sendMessage).toHaveBeenCalledTimes(1);
}

describe("MessagesView — a replaced refusal steals no keyboard (fix-14 / verifier round-13 F1)", () => {
  it("REGRESSION (verify-13 probe AA1 twin): 403 access_suspended, the parent Tabs to the search box while the re-reads are in flight, the re-reads land ended/access_revoked — the revoked alert renders and the keyboard stays in the search box", async () => {
    const reReads = await refuseDeferred("access_suspended", PAUSED_STAMPED);
    act(() => { searchBox().focus(); });
    expect(document.activeElement).toBe(searchBox());
    await act(async () => {
      reReads.list.resolve({ status: "success", data: [withAccess(REVOKED_LATER)] });
      reReads.thread.resolve({ status: "success", data: { messages: HISTORY, access: REVOKED_LATER } });
    });
    await settle();
    expectRevokedEndStands();
    expect(document.activeElement).toBe(searchBox());
  });

  it("the same for a TRANSIENT replacement: 403 access_pending, keyboard moved to the search box, the thread re-read lands suspended (the list re-read failed) — paused status renders, the keyboard stays where the parent put it; and the later current lift leaves it there too", async () => {
    const reReads = await refuseDeferred("access_pending", PENDING_STAMPED);
    act(() => { searchBox().focus(); });
    await act(async () => {
      reReads.list.resolve(LIST_FAILED);
      reReads.thread.resolve({ status: "success", data: { messages: HISTORY, access: PAUSED_LATER } });
    });
    await settle();
    expectPausedStands(false);
    expect(text()).toContain(M.states.staleTitle);
    expect(document.activeElement).toBe(searchBox());
    // The pause lifts: the composer reopens with the draft; the keyboard is NOT pulled out of the search box.
    await refreshLandsCurrent();
    expect(document.activeElement).toBe(searchBox());
  });

  it("control (AA2 twin): the keyboard LEFT on the banner stays on that same element through the replacement — and a lift after a replacement still hands it to the reopened composer, because it was still where this code parked it", async () => {
    const reReads = await refuseDeferred("access_pending", PENDING_STAMPED);
    const before = banner();
    await act(async () => {
      reReads.list.resolve(LIST_FAILED);
      reReads.thread.resolve({ status: "success", data: { messages: HISTORY, access: PAUSED_LATER } });
    });
    await settle();
    expectPausedStands(false);
    expect(banner()).toBe(before);
    expect(document.activeElement).toBe(banner());
    await refreshLandsCurrent();
    expect(document.activeElement).toBe(composer());
  });

  it("a FRESH refusal still parks the keyboard once, wherever it was: a lifted pause, the parent sends again from the search box, and the new 403 moves the keyboard to the banner", async () => {
    listConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [withAccess(ROW_CURRENT)] }));
    listThread.mockImplementation(() => Promise.resolve({ status: "success", data: { messages: HISTORY, access: ROW_CURRENT } }));
    sendMessage.mockResolvedValueOnce(refusal403WithAccess("access_suspended", PAUSED_STAMPED));
    await render();
    type(composer()!, "Hi there");
    await act(async () => { byText(M.send)!.click(); });
    await settle();
    // Lifted by the refusal's own re-reads (the row says current again).
    expect(composer()!.disabled).toBe(false);
    expect(composer()!.value).toBe("Hi there");
    act(() => { searchBox().focus(); });
    sendMessage.mockResolvedValueOnce(refusal403WithAccess("access_pending", PENDING_STAMPED));
    listConversations.mockImplementationOnce(() => Promise.resolve(LIST_FAILED));
    listThread.mockImplementationOnce(() => Promise.resolve(LIST_FAILED));
    await act(async () => { byText(M.send)!.click(); });
    await settle();
    expect(sendMessage).toHaveBeenCalledTimes(2);
    expect(bannerTitle()!.textContent).toBe(M.states.pendingTitle);
    expect(document.activeElement).toBe(banner());
  });
});

describe("MessagesView — the newest TRANSIENT statement replaces a held transient refusal (fix-14 / verifier round-13 F2)", () => {
  it("REGRESSION (verify-13 probe AA4 twin): 403 access_pending, re-reads FAIL, the invitation is accepted and the grant then paused, Refresh lands row + read suspended — the pane says paused (status, pausedBody), the row 'Paused', the cutoff is the pause's instant; nothing says 'hasn't been accepted yet'; the draft stays, the keyboard stays on the banner", async () => {
    await refuseThen("access_pending", PENDING_STAMPED, { list: LIST_FAILED, thread: LIST_FAILED });
    expect(banner()!.getAttribute("role")).toBe("status");
    expect(bannerTitle()!.textContent).toBe(M.states.pendingTitle);
    expect(cutoffLine()!.textContent).toContain(formatDateTime(PAUSED_SINCE, "en"));
    expect(document.activeElement).toBe(banner());
    listConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [withAccess(PAUSED_LATER)] }));
    listThread.mockImplementation(() => Promise.resolve({ status: "success", data: { messages: HISTORY, access: PAUSED_LATER } }));
    await act(async () => { buttonIn(listPane(), M.states.refresh)!.click(); });
    await settle();
    expectPausedStands();
    expect(document.activeElement).toBe(banner());
  });

  it("the list row ALONE landing suspended over a held pending refusal (the thread re-read failing) replaces it — row first; the transcript's own Refresh landing current does not lift it (the lift keys on the list row, unchanged)", async () => {
    await refuseThen("access_pending", PENDING_STAMPED, { list: LIST_FAILED, thread: LIST_FAILED });
    expect(bannerTitle()!.textContent).toBe(M.states.pendingTitle);
    listConversations.mockImplementationOnce(() => Promise.resolve({ status: "success", data: [withAccess(PAUSED_LATER)] }));
    listThread.mockImplementationOnce(() => Promise.resolve(LIST_FAILED));
    await act(async () => { buttonIn(listPane(), M.states.refresh)!.click(); });
    await settle();
    expect(banner()!.getAttribute("role")).toBe("status");
    expect(bannerTitle()!.textContent).toBe(M.states.pausedTitle);
    expect(bannerBody()!.textContent).toBe(M.states.pausedBody);
    expect(text()).not.toContain(M.states.pendingTitle);
    expect(rowAccess()!.getAttribute("data-row-access")).toBe("paused");
    expect(cutoffLine()!.textContent).toContain(formatDateTime(END_AT, "en"));
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Hi there");
    // The transcript's re-read failed, so its stale note offers Refresh; the list pane's does not (its read succeeded).
    expect(buttonIn(listPane(), M.states.refresh)).toBeNull();
    const refresh = buttons().find((b) => (b.textContent ?? "").trim() === M.states.refresh && !listPane().contains(b));
    expect(refresh).toBeTruthy();
    listConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [withAccess(ROW_CURRENT)] }));
    listThread.mockImplementation(() => Promise.resolve({ status: "success", data: { messages: HISTORY, access: ROW_CURRENT } }));
    await act(async () => { refresh!.click(); });
    await settle();
    // The transcript's Refresh re-reads the THREAD only; the lift keys on the LIST row (the unchanged fix-3 rule), so the
    // replaced pause stands beside the paused row — closed, draft kept, nothing sent (the lift on a list read that lands
    // current is proved above, in the F1 twins).
    expect(bannerTitle()!.textContent).toBe(M.states.pausedTitle);
    expect(rowAccess()!.getAttribute("data-row-access")).toBe("paused");
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Hi there");
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });

  it("the other direction: a PAUSED refusal whose OWN re-reads land pending (row and read) renders the pending status with the invitation copy and the pending statement's stamp, row 'Invitation pending'", async () => {
    await refuseThen("access_suspended", PAUSED_STAMPED, {
      list: { status: "success", data: [withAccess(PENDING_LATER)] },
      thread: { status: "success", data: { messages: HISTORY, access: PENDING_LATER } },
    });
    const b = banner();
    expect(b!.getAttribute("role")).toBe("status");
    expect(bannerTitle()!.textContent).toBe(M.states.pendingTitle);
    expect(bannerBody()!.textContent).toBe(M.states.pendingBody);
    expect(text()).not.toContain(M.states.pausedTitle);
    expect(text()).not.toContain(M.states.pausedBody);
    expect(rowAccess()!.getAttribute("data-row-access")).toBe("pending");
    expect(cutoffLine()!.textContent).toContain(formatDateTime(END_AT, "en"));
    expect(cutoffLine()!.textContent).not.toContain(formatDateTime(PAUSED_SINCE, "en"));
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Hi there");
    expect(composer()!.getAttribute("aria-describedby")).toBe(b!.id);
    expect(document.activeElement).toBe(b);
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });

  it("the thread read ALONE (the list re-read failed and keeps saying current) landing pending over a held pause replaces it too — the read is the later statement", async () => {
    await refuseThen("access_suspended", PAUSED_STAMPED, {
      list: LIST_FAILED,
      thread: { status: "success", data: { messages: HISTORY, access: PENDING_LATER } },
    });
    expect(bannerTitle()!.textContent).toBe(M.states.pendingTitle);
    expect(bannerBody()!.textContent).toBe(M.states.pendingBody);
    expect(cutoffLine()!.textContent).toContain(formatDateTime(END_AT, "en"));
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Hi there");
  });

  it("an END still outranks the transient axis: re-reads that land a PENDING row beside a REVOKED read render the revoked alert, never the invitation copy", async () => {
    await refuseThen("access_suspended", PAUSED_STAMPED, {
      list: { status: "success", data: [withAccess(PENDING_LATER)] },
      thread: { status: "success", data: { messages: HISTORY, access: REVOKED_LATER } },
    });
    expect(banner()!.getAttribute("role")).toBe("alert");
    expect(bannerTitle()!.textContent).toBe(M.states.revokedTitle);
    expect(bannerBody()!.textContent).toBe(M.states.revokedBody);
    expect(text()).not.toContain(M.states.pendingTitle);
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Hi there");
  });

  it("control — the SAME reason again replaces nothing: a pause refusal whose re-reads land the same pause keeps its own phase (no further thread read), and a held messaging_not_permitted is NOT replaced by a later paused row (an action verdict is a different fact — declared; the row badge says paused, the composer stays closed)", async () => {
    await refuseThen("access_suspended", PAUSED_STAMPED, {
      list: { status: "success", data: [withAccess(PAUSED_STAMPED)] },
      thread: { status: "success", data: { messages: HISTORY, access: PAUSED_STAMPED } },
    });
    expect(bannerTitle()!.textContent).toBe(M.states.pausedTitle);
    expect(rowAccess()!.getAttribute("data-row-access")).toBe("paused");
    expect(cutoffLine()!.textContent).toContain(formatDateTime(PAUSED_SINCE, "en"));
    const threadReads = listThread.mock.calls.length;
    await settle();
    expect(listThread.mock.calls.length).toBe(threadReads);
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Hi there");
    act(() => root!.unmount());
    root = null;
    container?.remove();
    container = null;
    vi.clearAllMocks();
    sendMessage.mockReset();
    listConversations.mockReset();
    listThread.mockReset();
    await refuseThen("messaging_not_permitted", ROW_CURRENT, { list: LIST_FAILED, thread: LIST_FAILED });
    expect(bannerTitle()!.textContent).toBe(M.states.notPermittedTitle);
    listConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [withAccess(PAUSED_LATER)] }));
    listThread.mockImplementation(() => Promise.resolve({ status: "success", data: { messages: HISTORY, access: PAUSED_LATER } }));
    await act(async () => { buttonIn(listPane(), M.states.refresh)!.click(); });
    await settle();
    expect(bannerTitle()!.textContent).toBe(M.states.notPermittedTitle);
    expect(banner()!.getAttribute("role")).toBe("alert");
    expect(rowAccess()!.getAttribute("data-row-access")).toBe("paused");
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Hi there");
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });
});

// ── fix-15 (verifier round-14 F1, F2) ────────────────────────────────────────
const listRowIn = (scope: ParentNode = listPane()) =>
  ([...scope.querySelectorAll("button")] as HTMLButtonElement[]).find((b) => (b.textContent ?? "").includes("Ms. Rivera")) ?? null;
const listSpinner = () => listPane().querySelector(".animate-spin");

/** Everything the pane must say once the newest read-path ROW is a waiting invitation stamped at END_AT beside a read that says current. */
function expectPendingRowStands() {
  const b = banner();
  expect(b).not.toBeNull();
  expect(b!.getAttribute("role")).toBe("status");
  expect(bannerTitle()!.textContent).toBe(M.states.pendingTitle);
  expect(bannerBody()!.textContent).toBe(M.states.pendingBody);
  expect(text()).not.toContain(M.states.pausedTitle);
  expect(text()).not.toContain(M.states.pausedBody);
  expect(text()).not.toContain(M.states.revokedTitle);
  expect(text()).not.toContain(M.states.expiredTitle);
  expect(rowAccess()!.getAttribute("data-row-access")).toBe("pending");
  expect(cutoffLine()!.textContent).toContain(formatDateTime(END_AT, "en"));
  expect(cutoffLine()!.textContent).not.toContain(formatDateTime(PAUSED_SINCE, "en"));
  expect(withheldNote()).toBeNull();
  expect(persisted()).toHaveLength(1);
  expect(composer()!.disabled).toBe(true);
  expect(composer()!.value).toBe("Hi there");
  expect(composer()!.getAttribute("aria-describedby")).toBe(b!.id);
  expect(sendMessage).toHaveBeenCalledTimes(1);
}

describe("MessagesView — a later ROW of the other transient kind beside a later read that says current follows the row (fix-15 / verifier round-14 F1)", () => {
  it("REGRESSION (verify-14 probe AB4 twin): 403 access_suspended, the refusal's own re-reads land the row PENDING beside a read that says CURRENT — the pane says 'Invitation pending' (status, pendingBody) beside the row badge 'pending', with the pending statement's own stamp; nothing says paused; the disagreeing row triggers ONE thread re-read and nothing loops", async () => {
    await refuseThen("access_suspended", PAUSED_STAMPED, {
      list: { status: "success", data: [withAccess(PENDING_LATER)] },
      thread: { status: "success", data: { messages: HISTORY, access: ROW_CURRENT } },
    });
    await settle();
    expectPendingRowStands();
    expect(document.activeElement).toBe(banner());
    // The row disagreed with the read, so the thread was re-read once for that row payload (it lands current again);
    // the replaced refusal is measured from that row from here on, so nothing re-reads or replaces again.
    const threadReads = listThread.mock.calls.length;
    await settle();
    await settle();
    expect(listThread.mock.calls.length).toBe(threadReads);
    expectPendingRowStands();
    // Enter and click are inert on the closed box: nothing is sent.
    await pressEnter();
    await act(async () => { byText(M.send)!.click(); });
    await settle();
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });

  it("the mirror: a held PENDING refusal whose re-reads land the row PAUSED beside a CURRENT read follows the row (paused status, pausedBody, the pause's stamp, row 'Paused') — and, with the keyboard moved to the search box meanwhile, steals nothing", async () => {
    const reReads = await refuseDeferred("access_pending", PENDING_STAMPED);
    act(() => { searchBox().focus(); });
    await act(async () => {
      reReads.list.resolve({ status: "success", data: [withAccess(PAUSED_LATER)] });
      reReads.thread.resolve({ status: "success", data: { messages: HISTORY, access: ROW_CURRENT } });
    });
    await settle();
    await settle();
    expectPausedStands();
    expect(document.activeElement).toBe(searchBox());
  });

  it("control: a newer row of the SAME kind beside a current read replaces nothing — the refusal keeps its own stamp and stays closed (the current-lift keys on the row, which is not current); and an END on the row beside a current read still wins", async () => {
    await refuseThen("access_suspended", PAUSED_STAMPED, {
      list: { status: "success", data: [withAccess(PAUSED_LATER)] },
      thread: { status: "success", data: { messages: HISTORY, access: ROW_CURRENT } },
    });
    await settle();
    await settle();
    expect(banner()!.getAttribute("role")).toBe("status");
    expect(bannerTitle()!.textContent).toBe(M.states.pausedTitle);
    expect(rowAccess()!.getAttribute("data-row-access")).toBe("paused");
    expect(cutoffLine()!.textContent).toContain(formatDateTime(PAUSED_SINCE, "en"));
    expect(cutoffLine()!.textContent).not.toContain(formatDateTime(END_AT, "en"));
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Hi there");
    expect(sendMessage).toHaveBeenCalledTimes(1);
    act(() => root!.unmount());
    root = null;
    container?.remove();
    container = null;
    vi.clearAllMocks();
    sendMessage.mockReset();
    listConversations.mockReset();
    listThread.mockReset();
    await refuseThen("access_suspended", PAUSED_STAMPED, {
      list: { status: "success", data: [withAccess(REVOKED_LATER)] },
      thread: { status: "success", data: { messages: HISTORY, access: ROW_CURRENT } },
    });
    await settle();
    expect(banner()!.getAttribute("role")).toBe("alert");
    expect(bannerTitle()!.textContent).toBe(M.states.revokedTitle);
    expect(bannerBody()!.textContent).toBe(M.states.revokedBody);
    expect(text()).not.toContain(M.states.pausedTitle);
    expect(rowAccess()!.getAttribute("data-row-access")).toBe("revoked");
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Hi there");
  });
});

describe("MessagesView — the list pane renders from what is HELD, so a Refresh over a FAILED list read blanks nothing (fix-15 / verifier round-14 F2)", () => {
  it("REGRESSION (verify-14 probe AB5 twin): pending refusal, re-reads FAIL, the parent Tabs to a list row, Refresh with the list read in flight — the held row stays mounted (no spinner) and keeps the keyboard; the stale banner and its Refresh stay until the server answers; the reload landing paused replaces the refusal without stealing the keyboard from the row", async () => {
    await refuseThen("access_pending", PENDING_STAMPED, { list: LIST_FAILED, thread: LIST_FAILED });
    expect(bannerTitle()!.textContent).toBe(M.states.pendingTitle);
    expect(buttonIn(listPane(), M.states.refresh)).not.toBeNull();
    const row = listRowIn();
    expect(row).not.toBeNull();
    act(() => { row!.focus(); });
    expect(document.activeElement).toBe(row);
    const list = deferred<unknown>();
    listConversations.mockImplementationOnce(() => list.promise);
    await act(async () => { buttonIn(listPane(), M.states.refresh)!.click(); });
    await settle();
    // In flight: the held list is still on screen — the SAME row element, focused — and nothing spins over it.
    expect(listRowIn()).toBe(row);
    expect(document.activeElement).toBe(row);
    expect(listSpinner()).toBeNull();
    expect(listPane().textContent).toContain(M.states.staleTitle);
    expect(buttonIn(listPane(), M.states.refresh)).not.toBeNull();
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Hi there");
    // The reload lands the row paused: the transient replacement (fix 14) — the keyboard stays on the row.
    await act(async () => { list.resolve({ status: "success", data: [withAccess(PAUSED_LATER)] }); });
    await settle();
    await settle();
    expect(bannerTitle()!.textContent).toBe(M.states.pausedTitle);
    expect(rowAccess()!.getAttribute("data-row-access")).toBe("paused");
    expect(listPane().textContent).not.toContain(M.states.staleTitle);
    expect(listRowIn()).toBe(row);
    expect(document.activeElement).toBe(row);
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Hi there");
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });

  it("the Refresh button itself keeps the keyboard through the reload it launched: it stays mounted while the read is in flight, the SAME element keeps the keyboard when the read fails again, and only the server's answer takes the banner away", async () => {
    await refuseThen("access_pending", PENDING_STAMPED, { list: LIST_FAILED, thread: LIST_FAILED });
    const refresh = buttonIn(listPane(), M.states.refresh)!;
    act(() => { refresh.focus(); });
    expect(document.activeElement).toBe(refresh);
    const first = deferred<unknown>();
    listConversations.mockImplementationOnce(() => first.promise);
    await act(async () => { refresh.click(); });
    await settle();
    expect(buttonIn(listPane(), M.states.refresh)).toBe(refresh);
    expect(document.activeElement).toBe(refresh);
    expect(listRowIn()).not.toBeNull();
    expect(listSpinner()).toBeNull();
    // The reload fails again: the banner and its button are the same elements; the keyboard is still on the button.
    await act(async () => { first.resolve(LIST_FAILED); });
    await settle();
    expect(buttonIn(listPane(), M.states.refresh)).toBe(refresh);
    expect(document.activeElement).toBe(refresh);
    expect(listRowIn()).not.toBeNull();
    expect(bannerTitle()!.textContent).toBe(M.states.pendingTitle);
    // A reload that succeeds takes the stale banner away; the row landing current lifts the refusal with the draft.
    listConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [withAccess(ROW_CURRENT)] }));
    listThread.mockImplementation(() => Promise.resolve({ status: "success", data: { messages: HISTORY, access: ROW_CURRENT } }));
    await act(async () => { refresh.click(); });
    await settle();
    expect(listPane().textContent).not.toContain(M.states.staleTitle);
    expect(buttonIn(listPane(), M.states.refresh)).toBeNull();
    expect(banner()).toBeNull();
    expect(composer()!.disabled).toBe(false);
    expect(composer()!.value).toBe("Hi there");
    expect(listRowIn()).not.toBeNull();
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });

  it("control: an ordinary refresh over a SUCCESSFUL list (the re-read an accepted send triggers) shows no stale banner and keeps the rows while it is in flight; a FIRST load still spins with nothing held", async () => {
    // First load: nothing held → the spinner, no rows, no stale banner.
    const firstList = deferred<unknown>();
    listConversations.mockImplementationOnce(() => firstList.promise);
    await render();
    expect(listSpinner()).not.toBeNull();
    expect(listRowIn()).toBeNull();
    expect(listPane().textContent).not.toContain(M.states.staleTitle);
    await act(async () => { firstList.resolve({ status: "success", data: [withAccess(ROW_CURRENT)] }); });
    await settle();
    expect(listSpinner()).toBeNull();
    const row = listRowIn();
    expect(row).not.toBeNull();
    act(() => { row!.click(); });
    await settle();
    // An accepted send re-reads the list: the rows stay, nothing spins, no stale banner during the ordinary refresh.
    sendMessage.mockResolvedValueOnce({ status: "success", data: PERSISTED });
    const reread = deferred<unknown>();
    listConversations.mockImplementationOnce(() => reread.promise);
    await compose("Thank you!");
    await settle();
    expect(listRowIn()).toBe(row);
    expect(listSpinner()).toBeNull();
    expect(listPane().textContent).not.toContain(M.states.staleTitle);
    await act(async () => { reread.resolve({ status: "success", data: [withAccess(ROW_CURRENT)] }); });
    await settle();
    expect(listPane().textContent).not.toContain(M.states.staleTitle);
    expect(listRowIn()).not.toBeNull();
  });
});

// ── fix-16 (verifier round-15 F1, F2) ────────────────────────────────────────
describe("MessagesView — a coeval CURRENT row beside a read of the other transient kind is the lift's, and the read path then decides (fix-16 / verifier round-15 F1)", () => {
  it("REGRESSION (verify-15 probe AC1 twin): 403 access_suspended, the re-reads land in ONE render the row CURRENT beside a read that says PENDING — the refusal lifts; the composer closes honestly from the newer READ (pending status, no row badge, the read's stamp, draft kept) with exactly ONE thread re-read for the disagreeing row; that re-read landing current reopens the composer with the draft and the keyboard", async () => {
    const reReads = await refuseDeferred("access_suspended", PAUSED_STAMPED);
    expect(bannerTitle()!.textContent).toBe(M.states.pausedTitle);
    const threadReadsBefore = listThread.mock.calls.length;
    // The disagreeing row's own thread re-read is DEFERRED, so the read-path reading in between can be observed.
    const reconcile = deferred<unknown>();
    listThread.mockImplementationOnce(() => reconcile.promise);
    await act(async () => {
      reReads.list.resolve({ status: "success", data: [withAccess(ROW_CURRENT)] });
      reReads.thread.resolve({ status: "success", data: { messages: HISTORY, access: PENDING_LATER } });
    });
    await settle();
    await settle();
    // ONE thread re-read: the reconcile effect's, for this row payload — the lift issues no second one.
    expect(listThread.mock.calls.length).toBe(threadReadsBefore + 1);
    // The read path's word, not the refusal's: the newer read says pending (status), the row says current (no badge).
    const b = banner();
    expect(b).not.toBeNull();
    expect(b!.getAttribute("role")).toBe("status");
    expect(bannerTitle()!.textContent).toBe(M.states.pendingTitle);
    expect(bannerBody()!.textContent).toBe(M.states.pendingBody);
    expect(text()).not.toContain(M.states.pausedTitle);
    expect(text()).not.toContain(M.states.pausedBody);
    expect(rowAccess()).toBeNull();
    expect(cutoffLine()!.textContent).toContain(formatDateTime(END_AT, "en"));
    expect(cutoffLine()!.textContent).not.toContain(formatDateTime(PAUSED_SINCE, "en"));
    expect(withheldNote()).toBeNull();
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Hi there");
    expect(composer()!.getAttribute("aria-describedby")).toBe(b!.id);
    expect(document.activeElement).toBe(b);
    expect(sendMessage).toHaveBeenCalledTimes(1);
    // The reconcile re-read lands current: both statements agree, the composer reopens with the draft and the keyboard.
    await act(async () => { reconcile.resolve({ status: "success", data: { messages: HISTORY, access: ROW_CURRENT } }); });
    await settle();
    await settle();
    expect(banner()).toBeNull();
    expect(cutoffLine()).toBeNull();
    expect(rowAccess()).toBeNull();
    expect(composer()!.disabled).toBe(false);
    expect(composer()!.value).toBe("Hi there");
    expect(document.activeElement).toBe(composer());
    expect(listThread.mock.calls.length).toBe(threadReadsBefore + 1);
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });

  it("the mirror: a held PENDING refusal, the row CURRENT beside a PAUSED read in one render — lifted; the read path closes with the paused status (no badge) until the one re-read lands current; the keyboard moved to the search box meanwhile stays there throughout", async () => {
    const reReads = await refuseDeferred("access_pending", PENDING_STAMPED);
    act(() => { searchBox().focus(); });
    const threadReadsBefore = listThread.mock.calls.length;
    const reconcile = deferred<unknown>();
    listThread.mockImplementationOnce(() => reconcile.promise);
    await act(async () => {
      reReads.list.resolve({ status: "success", data: [withAccess(ROW_CURRENT)] });
      reReads.thread.resolve({ status: "success", data: { messages: HISTORY, access: PAUSED_LATER } });
    });
    await settle();
    await settle();
    expect(listThread.mock.calls.length).toBe(threadReadsBefore + 1);
    expectPausedStands(false);
    expect(rowAccess()).toBeNull();
    expect(document.activeElement).toBe(searchBox());
    await act(async () => { reconcile.resolve({ status: "success", data: { messages: HISTORY, access: ROW_CURRENT } }); });
    await settle();
    await settle();
    expect(banner()).toBeNull();
    expect(composer()!.disabled).toBe(false);
    expect(composer()!.value).toBe("Hi there");
    expect(document.activeElement).toBe(searchBox());
    expect(listThread.mock.calls.length).toBe(threadReadsBefore + 1);
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });

  it("control: the thread read ALONE landing pending over a held pause (the list re-read FAILS, the row unchanged) still replaces it — the row did not change, so nothing lifts; a later list payload landing current then lifts it with the draft", async () => {
    const reReads = await refuseDeferred("access_suspended", PAUSED_STAMPED);
    await act(async () => {
      reReads.list.resolve(LIST_FAILED);
      reReads.thread.resolve({ status: "success", data: { messages: HISTORY, access: PENDING_LATER } });
    });
    await settle();
    await settle();
    expect(banner()!.getAttribute("role")).toBe("status");
    expect(bannerTitle()!.textContent).toBe(M.states.pendingTitle);
    expect(rowAccess()).toBeNull();
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Hi there");
    listConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [withAccess(ROW_CURRENT)] }));
    listThread.mockImplementation(() => Promise.resolve({ status: "success", data: { messages: HISTORY, access: ROW_CURRENT } }));
    await act(async () => { buttonIn(listPane(), M.states.refresh)!.click(); });
    await settle();
    await settle();
    expect(banner()).toBeNull();
    expect(composer()!.disabled).toBe(false);
    expect(composer()!.value).toBe("Hi there");
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });
});

describe("MessagesView — the stale banner's Refresh landing a SUCCESSFUL list hands a dropped keyboard to the list container, after the thread pane's own handoffs (fix-16 / verifier round-15 F2)", () => {
  /** Tear the tree and the mocks down between the arms of one test (a function, so the narrowing of `container` does not carry over). */
  function resetTree() {
    if (root) act(() => root!.unmount());
    root = null;
    container?.remove();
    container = null;
    vi.clearAllMocks();
    sendMessage.mockReset();
    listConversations.mockReset();
    listThread.mockReset();
  }
  it("REGRESSION (verify-15 probe AC3 twin): no refusal held; an accepted send whose list re-read FAILS shows the stale banner; the parent Tabs to Refresh and presses it; the reload succeeds — the banner and its button leave and the keyboard lands on the list container (named 'Conversations'), not on <body>", async () => {
    await render();
    sendMessage.mockResolvedValueOnce({ status: "success", data: PERSISTED });
    listConversations.mockImplementationOnce(() => Promise.resolve(LIST_FAILED));
    await compose("Thank you!");
    await settle();
    const refresh = buttonIn(listPane(), M.states.refresh);
    expect(refresh).not.toBeNull();
    act(() => { refresh!.focus(); });
    expect(document.activeElement).toBe(refresh);
    await act(async () => { refresh!.click(); });
    await settle();
    await settle();
    expect(buttonIn(listPane(), M.states.refresh)).toBeNull();
    expect(listPane().textContent).not.toContain(M.states.staleTitle);
    expect(document.activeElement).toBe(listPane());
    expect(listPane().getAttribute("aria-label")).toBe(M.scope.listLabel);
    expect(listPane().getAttribute("tabindex")).toBe("-1");
    expect(composer()!.disabled).toBe(false);
    expect(listRowIn()).not.toBeNull();
  });

  it("nothing is stolen: the same successful reload with the keyboard in the search box (Refresh clicked, not focused) leaves it there; and while the reload is in flight, or when it FAILS again, the keyboard stays on the Refresh button (fix-15) — the list rule waits for the success", async () => {
    await render();
    sendMessage.mockResolvedValueOnce({ status: "success", data: PERSISTED });
    listConversations.mockImplementationOnce(() => Promise.resolve(LIST_FAILED));
    await compose("Thank you!");
    await settle();
    const refresh = buttonIn(listPane(), M.states.refresh)!;
    act(() => { refresh.focus(); });
    const first = deferred<unknown>();
    listConversations.mockImplementationOnce(() => first.promise);
    await act(async () => { refresh.click(); });
    await settle();
    expect(document.activeElement).toBe(refresh);
    await act(async () => { first.resolve(LIST_FAILED); });
    await settle();
    await settle();
    expect(buttonIn(listPane(), M.states.refresh)).toBe(refresh);
    expect(document.activeElement).toBe(refresh);
    // The parent moves to the search box, then presses Refresh with the mouse: the reload succeeds, the keyboard stays put.
    act(() => { searchBox().focus(); });
    await act(async () => { refresh.click(); });
    await settle();
    await settle();
    expect(buttonIn(listPane(), M.states.refresh)).toBeNull();
    expect(document.activeElement).toBe(searchBox());
  });

  it("the thread pane's handoffs come first: with a refusal held and the keyboard on Refresh, a reload landing the row CURRENT lifts the refusal and the keyboard goes to the reopened composer; one landing the OTHER transient kind parks it on the access banner; one landing the SAME kind (no thread-side event) gives it to the list container", async () => {
    // (a) the lift → the composer.
    await refuseThen("access_pending", PENDING_STAMPED, { list: LIST_FAILED, thread: LIST_FAILED });
    let refresh = buttonIn(listPane(), M.states.refresh)!;
    act(() => { refresh.focus(); });
    listConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [withAccess(ROW_CURRENT)] }));
    listThread.mockImplementation(() => Promise.resolve({ status: "success", data: { messages: HISTORY, access: ROW_CURRENT } }));
    await act(async () => { refresh.click(); });
    await settle();
    await settle();
    expect(buttonIn(listPane(), M.states.refresh)).toBeNull();
    expect(banner()).toBeNull();
    expect(composer()!.disabled).toBe(false);
    expect(composer()!.value).toBe("Hi there");
    expect(document.activeElement).toBe(composer());
    // (b) the replacement → the access banner.
    resetTree();
    await refuseThen("access_pending", PENDING_STAMPED, { list: LIST_FAILED, thread: LIST_FAILED });
    refresh = buttonIn(listPane(), M.states.refresh)!;
    act(() => { refresh.focus(); });
    listConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [withAccess(PAUSED_LATER)] }));
    await act(async () => { refresh.click(); });
    await settle();
    await settle();
    expect(buttonIn(listPane(), M.states.refresh)).toBeNull();
    expect(bannerTitle()!.textContent).toBe(M.states.pausedTitle);
    expect(rowAccess()!.getAttribute("data-row-access")).toBe("paused");
    expect(document.activeElement).toBe(banner());
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Hi there");
    // (c) the same kind again → nothing on the thread side owns it → the list container.
    resetTree();
    await refuseThen("access_pending", PENDING_STAMPED, { list: LIST_FAILED, thread: LIST_FAILED });
    refresh = buttonIn(listPane(), M.states.refresh)!;
    act(() => { refresh.focus(); });
    listConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [withAccess(PENDING_LATER)] }));
    await act(async () => { refresh.click(); });
    await settle();
    await settle();
    expect(buttonIn(listPane(), M.states.refresh)).toBeNull();
    expect(bannerTitle()!.textContent).toBe(M.states.pendingTitle);
    expect(cutoffLine()!.textContent).toContain(formatDateTime(PAUSED_SINCE, "en"));
    expect(document.activeElement).toBe(listPane());
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Hi there");
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });
});
