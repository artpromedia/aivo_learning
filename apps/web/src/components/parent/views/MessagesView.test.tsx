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
import type { Conversation, ConversationParticipant, Learner, Message } from "@/lib/contracts/types";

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

const listConversations = vi.fn();
const listMessages = vi.fn();
const sendMessage = vi.fn();

vi.mock("@/lib/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api")>("@/lib/api");
  return {
    ...actual,
    listConversations: (...a: unknown[]) => listConversations(...a),
    listMessages: (...a: unknown[]) => listMessages(...a),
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
  listMessages.mockResolvedValue({ status: "success", data: HISTORY });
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
const composer = () =>
  document.body.querySelector(`input[aria-label="${M.composer}"]`) as HTMLInputElement | null;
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
/** 403 with no reason — the pre-D03 body. Still read as ended access, never as a revocation. */
const FORBIDDEN = {
  status: "error",
  error: { code: "SVC_403", message: "Forbidden", ref: "AIVO-SVC-403", details: { error: "Forbidden" } },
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

  it("REGRESSION: a 403 disables the composer with a reason, and history stays readable", async () => {
    sendMessage.mockResolvedValueOnce(FORBIDDEN);
    await render();
    await compose("Thank you!");
    await settle();

    expect(text()).toContain(M.states.expiredTitle);
    expect(text()).toContain(M.states.expiredBody);
    expect(composer()!.disabled).toBe(true);
    expect(byText(M.send)!.disabled).toBe(true);
    // Read access is untouched: the transcript is still there.
    expect(text()).toContain("Mia read aloud for ten minutes today.");
    expect(persisted()).toHaveLength(1);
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
    listMessages.mockResolvedValue({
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
    listMessages.mockResolvedValue({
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
