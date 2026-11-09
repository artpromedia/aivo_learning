// @vitest-environment jsdom
/**
 * D01 §2 fix-1 — access & draft safety on the ROLE inboxes (teacher /
 * therapist / caregiver; contract C02). Verifier F3: this surface ignored
 * `Conversation.access`, sent no destination intent and showed every failure
 * as a toast over a live composer. Every test drives the REAL `RoleMessages`
 * with only the transport, the toast hook and next-intl mocked.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../messages/en.json";
import type { Conversation, ConversationAccess, Message } from "@/lib/contracts/types";
import { formatDateTime } from "@/lib/time";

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
    useTranslations: (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
      const full = ns ? `${ns}.${key}` : key;
      const raw = lookup(full);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
      return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
  };
});

const listConversations = vi.fn();
const listThread = vi.fn();
const sendMessage = vi.fn();
const listStudentsForTeacher = vi.fn();
vi.mock("@/lib/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api")>("@/lib/api");
  return {
    ...actual,
    listConversations: (...a: unknown[]) => listConversations(...a),
    listThread: (...a: unknown[]) => listThread(...a),
    sendMessage: (...a: unknown[]) => sendMessage(...a),
    listStudentsForTeacher: (...a: unknown[]) => listStudentsForTeacher(...a),
  };
});

const toast = vi.fn();
vi.mock("@/components/primitives/Toast", () => ({ useToast: () => ({ toast }) }));

/** The caregiver area's scope (null outside the caregiver layout, as `useOptionalCaregiverScope` returns). */
let caregiverCtx: { learners: { learnerId: string }[]; nameFor: (id: string) => string | null } | null = null;
vi.mock("@/components/caregiver/CaregiverScope", () => ({ useOptionalCaregiverScope: () => caregiverCtx }));

import { RoleMessages } from "./RoleMessages";

const CUTOFF = "2026-09-20T09:30:00.000Z";
const MIA = "learner-mia";
const THEO = "learner-theo";

const access = (
  state: ConversationAccess["state"],
  reason: string | null,
  extra: Partial<ConversationAccess> = {},
): ConversationAccess => ({ state, reason, endedAt: null, visibleThrough: null, historyWithheld: false, ...extra });
const CURRENT = access("current", null);
const REVOKED = access("ended", "access_revoked", { endedAt: CUTOFF, visibleThrough: CUTOFF });
const EXPIRED = access("ended", "access_expired", { endedAt: CUTOFF, visibleThrough: CUTOFF });
const ABSENT = access("ended", "access_absent", { historyWithheld: true });

const convo = (a: ConversationAccess, learnerId: string | null = MIA): Conversation => ({
  id: "t-mia",
  name: "Pat Chen",
  initials: "PC",
  avatarColor: "#6366f1",
  preview: "See you Thursday",
  lastAt: "2026-09-21T14:05:00.000Z",
  unread: 0,
  archived: false,
  learnerId,
  participants: [],
  access: a,
});

const HISTORY: Message[] = [
  { id: "m-1", conversationId: "t-mia", authorId: "u-parent", mine: false, body: "Thanks for the update on Mia.", sentAt: "2026-09-21T13:00:00.000Z" },
];
/** The teacher's class as `listStudentsForTeacher` returns it (only `id` and `name` are read here). */
const ROSTER = [
  { id: MIA, name: "Mia Chen" },
  { id: THEO, name: "Theo Chen" },
] as unknown as import("@/lib/contracts/types").RosterStudent[];
const PERSISTED: Message = { id: "m-2", conversationId: "t-mia", authorId: "u-teacher", mine: true, body: "Of course!", sentAt: "2026-09-21T14:10:00.000Z" };

const refusal403 = (error: string, extra: Record<string, unknown> = {}) => ({
  status: "error",
  error: { code: "SVC_403", message: error, ref: "AIVO-SVC-403", details: { error, ...extra } },
});
const MISMATCH = {
  status: "error",
  error: { code: "SVC_409", message: "learner_mismatch", ref: "AIVO-SVC-409", details: { error: "learner_mismatch", threadLearnerId: THEO } },
};

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  vi.clearAllMocks();
  LOCALE.value = "en";
  Element.prototype.scrollIntoView = vi.fn();
  listConversations.mockResolvedValue({ status: "success", data: [convo(CURRENT)] });
  listThread.mockResolvedValue({ status: "success", data: { messages: HISTORY, access: null } });
  sendMessage.mockResolvedValue({ status: "success", data: PERSISTED });
  // The teacher's class, as family-svc scopes it (`RosterStudent { id, name }`).
  listStudentsForTeacher.mockResolvedValue({ status: "success", data: ROSTER });
  caregiverCtx = null;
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
    root!.render(React.createElement(RoleMessages, { title: "Messages", subtitle: "Families of your students.", accent: "#0D9488", role: "teacher" }));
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
const byText = (label: string) => buttons().find((b) => (b.textContent ?? "").trim() === label) ?? null;
const composer = () => document.body.querySelector(`input[aria-label="${M.composer}"]`) as HTMLInputElement | null;
const persisted = () => [...document.body.querySelectorAll('[data-message-state="persisted"]')];
const banner = () => {
  const id = composer()!.getAttribute("aria-describedby");
  return id ? document.getElementById(id) : null;
};
const rowAccess = () => document.body.querySelector("[data-row-access]") as HTMLElement | null;
const intents = () => sendMessage.mock.calls.map((c) => c[2]);

function type(el: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!;
  act(() => {
    setter.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
async function compose(body: string) {
  type(composer()!, body);
  await act(async () => {
    byText(M.send)!.click();
  });
  await settle();
}

describe("RoleMessages — access states from the thread row (D01 §2 / C02, verifier F3)", () => {
  it("REGRESSION: a row that says access_revoked opens with the composer closed, an alert banner, the row badge and the frozen-history cutoff — nothing is sent", async () => {
    listConversations.mockResolvedValue({ status: "success", data: [convo(REVOKED)] });
    await render();
    expect(composer()!.disabled).toBe(true);
    expect(byText(M.send)!.disabled).toBe(true);
    expect(composer()!.placeholder).toBe(M.states.composerOff);
    const b = banner();
    expect(b).toBeTruthy();
    expect(b!.getAttribute("role")).toBe("alert");
    expect(b!.textContent).toContain(M.states.revokedTitle);
    expect(b!.textContent).toContain(M.states.revokedBody);
    expect(text()).not.toContain(M.states.expiredTitle);
    expect(rowAccess()!.getAttribute("data-row-access")).toBe("revoked");
    expect(rowAccess()!.textContent).toContain(M.states.rowEnded);
    expect(text()).toContain(M.states.historyThrough.replace("{when}", formatDateTime(CUTOFF, "en")));
    expect(persisted()).toHaveLength(1);
    // Opening a thread does not steal focus.
    expect(document.activeElement).toBe(document.body);
    await act(async () => {
      composer()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
      byText(M.send)!.click();
    });
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it("access_expired on the row renders the EXPIRED copy (a caregiver/therapist grant that ran out), never the revoked one", async () => {
    listConversations.mockResolvedValue({ status: "success", data: [convo(EXPIRED)] });
    await render();
    expect(banner()!.textContent).toContain(M.states.expiredTitle);
    expect(banner()!.textContent).toContain(M.states.expiredBody);
    expect(text()).not.toContain(M.states.revokedTitle);
    expect(composer()!.disabled).toBe(true);
  });

  it("access_absent with a withheld history is an explained state — no 'TODAY' divider, no cutoff line, expired copy", async () => {
    listConversations.mockResolvedValue({ status: "success", data: [convo(ABSENT)] });
    listThread.mockResolvedValue({ status: "success", data: { messages: [], access: null } });
    await render();
    const note = document.body.querySelector('[data-history="withheld"]');
    expect(note).toBeTruthy();
    expect(note!.getAttribute("role")).toBe("status");
    expect(note!.textContent).toContain(M.states.historyWithheldTitle);
    expect(text()).not.toContain(M.today);
    expect(document.body.querySelector('[data-history="cutoff"]')).toBeNull();
    expect(banner()!.textContent).toContain(M.states.expiredTitle);
    // fix-10 / verifier round-9 F1: beside a withheld history the banner makes no
    // promise about reading it (`expiredBodyWithheld`), and the note says the access ended.
    expect(banner()!.querySelector("p")!.textContent).toBe(M.states.expiredBodyWithheld);
    expect(text()).not.toContain(M.states.expiredBody);
    expect(note!.textContent).toContain(M.states.historyWithheldBody);
    expect(text()).not.toContain(M.states.revokedTitle);
  });

  it("a current row: no banner, no badge, no cutoff; send carries the thread's learner as intent and renders only the row the server returned", async () => {
    await render();
    expect(banner()).toBeNull();
    expect(rowAccess()).toBeNull();
    expect(document.body.querySelector('[data-history]')).toBeNull();
    await compose("Of course!");
    expect(sendMessage).toHaveBeenCalledWith("t-mia", "Of course!", MIA);
    expect(persisted()).toHaveLength(2);
    expect(composer()!.value).toBe("");
    expect(toast).not.toHaveBeenCalled();
  });
});

describe("RoleMessages — refused sends (D01 §2 / C02, verifier F3)", () => {
  it.each([
    ["access_revoked", "revoked", "alert"],
    ["access_expired", "expired", "alert"],
    ["access_absent", "expired", "alert"],
    ["not_participant", "expired", "alert"],
    ["access_suspended", "paused", "status"],
    ["access_pending", "pending", "status"],
    ["messaging_not_permitted", "notPermitted", "alert"],
  ] as const)("REGRESSION: 403 %s → %s copy in a %s banner, composer closed with aria-describedby, focus on the banner, draft kept, list re-read, no toast", async (code, key, role) => {
    sendMessage.mockResolvedValueOnce(refusal403(code));
    await render();
    const reads = listConversations.mock.calls.length;
    await compose("Of course!");
    const titles = M.states as Record<string, string>;
    expect(banner()).toBeTruthy();
    expect(banner()!.getAttribute("role")).toBe(role);
    expect(banner()!.textContent).toContain(titles[`${key}Title`]);
    expect(banner()!.textContent).toContain(titles[`${key}Body`]);
    expect(document.activeElement).toBe(banner());
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.placeholder).toBe(M.states.composerOff);
    expect(composer()!.value).toBe("Of course!");
    expect(byText(M.send)!.disabled).toBe(true);
    expect(persisted()).toHaveLength(1);
    expect(listConversations.mock.calls.length).toBeGreaterThan(reads);
    expect(toast).not.toHaveBeenCalled();
  });

  it("a 403 naming NO access reason (403 { error: 'Forbidden role', code: 'FORBIDDEN_ROLE' }) is a neutral 'not sent' toast — composer live, no expiry claim", async () => {
    sendMessage.mockResolvedValueOnce(refusal403("Forbidden role", { code: "FORBIDDEN_ROLE" }));
    await render();
    await compose("Of course!");
    expect(toast).toHaveBeenCalledWith(M.states.rejectedBody, { tone: "error" });
    expect(banner()).toBeNull();
    for (const k of ["expiredTitle", "expiredBody", "revokedTitle"] as const) expect(text()).not.toContain(M.states[k]);
    expect(composer()!.disabled).toBe(false);
    expect(composer()!.value).toBe("Of course!");
    expect(persisted()).toHaveLength(1);
  });

  it("REGRESSION: a 409 learner_mismatch keeps the draft in a live, focused composer under an alert; a second Send is PINNED to the composed-for learner; clearing the box releases it", async () => {
    sendMessage.mockResolvedValueOnce(MISMATCH).mockResolvedValueOnce(MISMATCH);
    await render();
    await compose("Of course!");
    const alert = [...document.body.querySelectorAll('[role="alert"]')].find((el) => (el.textContent ?? "").includes(M.states.mismatchTitle));
    expect(alert).toBeTruthy();
    // Fix-3 (verifier F1): the learner is named from the teacher's own class
    // roster, as captured at send time — the named copy, not the unnamed one.
    expect(alert!.textContent).toContain(M.states.mismatchBody.replace("{child}", "Mia Chen"));
    expect(alert!.textContent).toContain(M.states.mismatchNext.replace("{child}", "Mia Chen"));
    expect(alert!.textContent).not.toContain(M.states.mismatchBodyUnnamed);
    expect(composer()!.disabled).toBe(false);
    expect(composer()!.value).toBe("Of course!");
    expect(document.activeElement).toBe(composer());
    expect(persisted()).toHaveLength(1);
    expect(toast).not.toHaveBeenCalled();

    await act(async () => {
      byText(M.send)!.click();
    });
    await settle();
    expect(intents()).toEqual([MIA, MIA]);
    expect(composer()!.value).toBe("Of course!");

    type(composer()!, "");
    await settle();
    expect(text()).not.toContain(M.states.mismatchTitle);
  });

  it("a transport failure keeps the toast path (retryable) with the draft kept and the composer live", async () => {
    sendMessage.mockResolvedValueOnce({ status: "error", error: { code: "SERVICE_UNREACHABLE", message: "" } });
    await render();
    await compose("Of course!");
    expect(toast).toHaveBeenCalledTimes(1);
    expect(composer()!.value).toBe("Of course!");
    expect(composer()!.disabled).toBe(false);
    expect(persisted()).toHaveLength(1);
  });
});

describe("RoleMessages — locale and hit targets (verifier F5 / F6)", () => {
  it("the cutoff instant follows next-intl's locale; composer and Send are ≥44 px by class", async () => {
    LOCALE.value = "de";
    listConversations.mockResolvedValue({ status: "success", data: [convo(REVOKED)] });
    await render();
    const cut = document.body.querySelector('[data-history="cutoff"]') as HTMLElement;
    expect(cut.textContent).toContain(M.states.historyThrough.replace("{when}", formatDateTime(CUTOFF, "de")));
    expect(cut.textContent).not.toContain(formatDateTime(CUTOFF, "en"));
    expect(composer()!.className).toContain("h-11");
    expect(byText(M.send)!.className).toContain("min-h-11");
  });
});

/* ------------------------------------------------------------------------ */
/* Fix round 2 — verifier F2 / F3 / F4 / F6 on the role inboxes              */
/* ------------------------------------------------------------------------ */

const LIST_FAILED = { status: "error", error: { code: "SVC_503", message: "comms request failed", ref: "AIVO-SVC-503" } };
/** First list read succeeds (current seat); every later read fails. */
function listThenFail(first: Conversation[]) {
  let reads = 0;
  listConversations.mockImplementation(() => {
    reads += 1;
    return Promise.resolve(reads === 1 ? { status: "success", data: first } : LIST_FAILED);
  });
  return () => reads;
}
const stale = () => [...document.body.querySelectorAll('[role="status"]')].find((el) => (el.textContent ?? "").includes(M.states.staleTitle)) ?? null;

describe("RoleMessages — a FAILED list re-read after a refusal keeps the pane, the banner and the draft (fix-2 / verifier F2)", () => {
  it("REGRESSION (verify-1 §5.2): after a 403 access_revoked, a FAILED re-read does not take the banner, the closed composer or the draft away — the list degrades to 'may be out of date'", async () => {
    const reads = listThenFail([convo(CURRENT)]);
    sendMessage.mockResolvedValueOnce(refusal403("access_revoked"));
    await render();
    await compose("Of course!");
    await settle();
    expect(reads()).toBeGreaterThan(1);
    expect(composer()).toBeTruthy();
    expect(composer()!.value).toBe("Of course!");
    expect(composer()!.disabled).toBe(true);
    expect(banner()!.textContent).toContain(M.states.revokedTitle);
    expect(text()).toContain("Thanks for the update on Mia.");
    // The list is still there (held), marked stale — not swapped for an error state.
    expect(stale()).toBeTruthy();
    expect(text()).toContain("Pat Chen");
    expect(persisted()).toHaveLength(1);
    expect(toast).not.toHaveBeenCalled();
  });

  it("REGRESSION (verify-1 §5.2): after a 409 learner_mismatch, a FAILED re-read does not take the draft or the mismatch alert away", async () => {
    const reads = listThenFail([convo(CURRENT)]);
    sendMessage.mockResolvedValueOnce(MISMATCH);
    await render();
    await compose("Could we review the reading goal?");
    await settle();
    expect(reads()).toBeGreaterThan(1);
    expect(composer()).toBeTruthy();
    expect(composer()!.value).toBe("Could we review the reading goal?");
    expect(composer()!.disabled).toBe(false);
    expect(text()).toContain(M.states.mismatchTitle);
    expect(stale()).toBeTruthy();
    // Refresh on the stale banner re-reads; a Send meanwhile is still pinned to the composed-for learner.
    await act(async () => {
      byText(M.send)!.click();
    });
    await settle();
    expect(intents()).toEqual([MIA, MIA]);
  });

  it("a SUCCEEDING re-read that no longer returns the thread keeps the pane while refused words are held (retained row)", async () => {
    let reads = 0;
    listConversations.mockImplementation(() => {
      reads += 1;
      return Promise.resolve({ status: "success", data: reads === 1 ? [convo(CURRENT)] : [] });
    });
    sendMessage.mockResolvedValueOnce(refusal403("access_revoked"));
    await render();
    await compose("Of course!");
    await settle();
    expect(reads).toBeGreaterThan(1);
    expect(composer()).toBeTruthy();
    expect(composer()!.value).toBe("Of course!");
    expect(composer()!.disabled).toBe(true);
    expect(banner()!.textContent).toContain(M.states.revokedTitle);
  });

  it("a first load that fails still renders the error state (nothing held to fall back on)", async () => {
    listConversations.mockResolvedValue(LIST_FAILED);
    await render();
    expect(composer()).toBeNull();
    expect(stale()).toBeNull();
    expect(byText(enMessages.common.actions.tryAgain)).toBeTruthy();
  });
});

describe("RoleMessages — the cutoff is stated from the 403 body when the re-read cannot say it (fix-2 / verifier F3)", () => {
  it("403 { access_expired, access } whose re-read FAILS: the frozen-history cutoff comes from the refusal's own `access`", async () => {
    listThenFail([convo(CURRENT)]);
    sendMessage.mockResolvedValueOnce(refusal403("access_expired", { access: EXPIRED }));
    await render();
    expect(document.body.querySelector('[data-history="cutoff"]')).toBeNull();
    await compose("Of course!");
    await settle();
    expect(banner()!.textContent).toContain(M.states.expiredTitle);
    expect(rowAccess()).toBeNull();
    const cut = document.body.querySelector('[data-history="cutoff"]') as HTMLElement | null;
    expect(cut).toBeTruthy();
    expect(cut!.textContent).toContain(M.states.historyThrough.replace("{when}", formatDateTime(CUTOFF, "en")));
  });
});

describe("RoleMessages — the recipient stays explicit in every state (fix-2 / verifier F4)", () => {
  const PARTICIPANTS = [
    { id: "u-teacher", displayName: "Pat Chen", role: "teacher" as const, self: true },
    { id: "u-parent", displayName: "Jordan Lee", role: "parent" as const, self: false },
    { id: "u-okafor", displayName: "Dr. Okafor", role: "therapist" as const, self: false },
    { id: "u-elsewhere", displayName: null, role: null, self: false },
  ];
  const withLine = (list: string) => M.participants.list.replace("{list}", list);
  const entry = (name: string, role: keyof typeof M.participants.roles) =>
    M.participants.entry.replace("{name}", name).replace("{role}", M.participants.roles[role]);

  it("names the thread's OTHER members above the composer (role=group), from the wire — while the composer is closed too", async () => {
    listConversations.mockResolvedValue({ status: "success", data: [{ ...convo(REVOKED), participants: PARTICIPANTS }] });
    await render();
    const group = document.body.querySelector('[role="group"]') as HTMLElement | null;
    expect(group).toBeTruthy();
    expect(group!.getAttribute("aria-label")).toBe(M.participants.participantsLabel);
    expect(group!.textContent).toBe(withLine(`${entry("Jordan Lee", "parent")} · ${entry("Dr. Okafor", "therapist")}`));
    // The reader is not listed as someone they talk to; the unnamed member is not shown as an id.
    expect(group!.textContent).not.toContain("Pat Chen");
    expect(text()).not.toContain("u-elsewhere");
    expect(composer()!.disabled).toBe(true);
    // Wraps rather than clips at phone width.
    expect(group!.className).toContain("break-words");
    expect(group!.className).not.toMatch(/truncate|whitespace-nowrap/);
  });

  it("renders no recipients line when the wire names nobody", async () => {
    await render();
    expect(document.body.querySelector('[role="group"]')).toBeNull();
    expect(text()).not.toContain(M.participants.list.split("{list}")[0]);
  });
});

describe("RoleMessages — phone-width layout (fix-2 / verifier F6)", () => {
  it("the two-pane grid takes its fixed height from `lg` only; the list and thread carry their own bounds below it", async () => {
    await render();
    const grid = document.body.querySelector(".grid") as HTMLElement;
    expect(grid.className).toContain("lg:h-[580px]");
    expect(grid.className).not.toMatch(/(^|\s)h-\[580px\]/);
    expect(grid.children[0].className).toContain("max-h-[420px]");
    expect(grid.children[1].className).toContain("min-h-[460px]");
  });
});

/* ------------------------------------------------------------------------ */
/* Fix round 3 — verifier F1 (child caption) / F2 (thread read's access) /   */
/* F3 (a lifted pause reopens) on the role inboxes                           */
/* ------------------------------------------------------------------------ */

const headerSubject = () => document.body.querySelector("[data-thread-subject]") as HTMLElement | null;
const composerSubject = () => document.body.querySelector("[data-composer-subject]") as HTMLElement | null;
const rowSubjects = () => [...document.body.querySelectorAll("[data-row-subject]")].map((el) => (el.textContent ?? "").trim());
const about = (child: string) => M.about.replace("{child}", child);
const SUSPENDED = access("suspended", "access_suspended", { visibleThrough: CUTOFF });
const cutoffLine = () => document.body.querySelector('[data-history="cutoff"]') as HTMLElement | null;

describe("RoleMessages — the current child stays explicit on the role inboxes (fix-3 / verifier F1)", () => {
  it("REGRESSION: a REVOKED thread names its child from the teacher's own class roster — in the header, on the composer's context row and on the list row — while the composer is closed", async () => {
    listConversations.mockResolvedValue({ status: "success", data: [convo(REVOKED)] });
    await render();
    expect(listStudentsForTeacher).toHaveBeenCalled();
    expect(composer()!.disabled).toBe(true);
    expect(banner()!.textContent).toContain(M.states.revokedTitle);
    expect(headerSubject()!.textContent).toBe(about("Mia Chen"));
    expect(composerSubject()!.textContent).toBe(about("Mia Chen"));
    expect(rowSubjects()).toEqual([about("Mia Chen")]);
    // Wrapping, not clipping, on the context row (phone width).
    expect(composerSubject()!.className).toContain("break-words");
    expect(composerSubject()!.className).not.toMatch(/truncate|whitespace-nowrap/);
    // Nothing else names a learner: the caption is the roster's word, not an id.
    expect(text()).not.toContain(MIA);
  });

  it("a learner the roster does not list is said to be exactly that — never a guessed name; a thread about no one child says so", async () => {
    listStudentsForTeacher.mockResolvedValue({ status: "success", data: [{ id: THEO, name: "Theo Chen" }] });
    listConversations.mockResolvedValue({
      status: "success",
      data: [convo(CURRENT), { ...convo(CURRENT, null), id: "t-office", name: "Front office" }],
    });
    await render();
    expect(headerSubject()!.textContent).toBe(M.scope.unresolvedChild);
    expect(composerSubject()!.textContent).toBe(M.scope.unresolvedChild);
    expect(rowSubjects()).toEqual([M.scope.unresolvedChild, M.scope.generalThread]);
    expect(text()).not.toContain("Theo Chen");
  });

  it("a 409 whose learner the roster cannot name falls back to the UNNAMED mismatch copy rather than an invented name", async () => {
    listStudentsForTeacher.mockResolvedValue({ status: "success", data: [] });
    sendMessage.mockResolvedValueOnce(MISMATCH);
    await render();
    await compose("Of course!");
    const alert = [...document.body.querySelectorAll('[role="alert"]')].find((el) => (el.textContent ?? "").includes(M.states.mismatchTitle));
    expect(alert!.textContent).toContain(M.states.mismatchBodyUnnamed);
    expect(alert!.textContent).toContain(M.states.mismatchNextUnnamed);
    expect(alert!.textContent).not.toContain("{child}");
    expect(intents()).toEqual([MIA]);
  });

  it("the 409 banner names the child as captured at SEND time: a re-read that relabels the thread cannot rewrite it", async () => {
    let reads = 0;
    listConversations.mockImplementation(() => {
      reads += 1;
      return Promise.resolve({ status: "success", data: [convo(CURRENT, reads === 1 ? MIA : THEO)] });
    });
    sendMessage.mockResolvedValueOnce(MISMATCH);
    await render();
    expect(headerSubject()!.textContent).toBe(about("Mia Chen"));
    await compose("Of course!");
    await settle();
    expect(reads).toBeGreaterThan(1);
    // The pane now truthfully says Theo; the banner still says the words were for Mia.
    expect(headerSubject()!.textContent).toBe(about("Theo Chen"));
    const alert = [...document.body.querySelectorAll('[role="alert"]')].find((el) => (el.textContent ?? "").includes(M.states.mismatchTitle));
    expect(alert!.textContent).toContain(M.states.mismatchBody.replace("{child}", "Mia Chen"));
    expect(alert!.textContent).not.toContain("Theo");
  });

  it("a succeeding re-read that no longer returns the held thread stops asserting which child it is about (unlistedThread)", async () => {
    let reads = 0;
    listConversations.mockImplementation(() => {
      reads += 1;
      return Promise.resolve({ status: "success", data: reads === 1 ? [convo(CURRENT)] : [] });
    });
    sendMessage.mockResolvedValueOnce(refusal403("access_revoked"));
    await render();
    await compose("Of course!");
    await settle();
    expect(composer()!.disabled).toBe(true);
    expect(headerSubject()!.textContent).toBe(M.scope.unlistedThread);
    expect(composerSubject()!.textContent).toBe(M.scope.unlistedThread);
  });

  it("the CAREGIVER inbox names the child from the caregiver's ACCEPTED grants (CaregiverScope), reads no class roster, and leaves a learner it may not name unresolved", async () => {
    caregiverCtx = {
      learners: [{ learnerId: MIA }, { learnerId: THEO }],
      // Theo's profile read was refused: no name, so no caption is invented for him.
      nameFor: (id: string) => (id === MIA ? "Mia Chen" : null),
    };
    listConversations.mockResolvedValue({
      status: "success",
      data: [convo(EXPIRED), { ...convo(CURRENT, THEO), id: "t-theo", name: "Mr. Lane" }],
    });
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root!.render(React.createElement(RoleMessages, { title: "Messages", subtitle: "Shared with you.", accent: "#0D9488", role: "caregiver" }));
    });
    await settle();
    expect(listStudentsForTeacher).not.toHaveBeenCalled();
    expect(banner()!.textContent).toContain(M.states.expiredTitle);
    expect(headerSubject()!.textContent).toBe(about("Mia Chen"));
    expect(rowSubjects()).toEqual([about("Mia Chen"), M.scope.unresolvedChild]);
  });
});

describe("RoleMessages — the thread read's own `access` closes the composer (fix-3 / verifier F2)", () => {
  it("REGRESSION: list row CURRENT, thread read access REVOKED (the seat ended between the two reads) → closed composer, revoked alert, cutoff from the read, nothing sent", async () => {
    listThread.mockResolvedValue({ status: "success", data: { messages: HISTORY, access: REVOKED } });
    await render();
    expect(composer()!.disabled).toBe(true);
    expect(byText(M.send)!.disabled).toBe(true);
    expect(banner()!.getAttribute("role")).toBe("alert");
    expect(banner()!.textContent).toContain(M.states.revokedTitle);
    expect(cutoffLine()!.textContent).toContain(M.states.historyThrough.replace("{when}", formatDateTime(CUTOFF, "en")));
    // The row itself still says current — no badge is invented for it.
    expect(rowAccess()).toBeNull();
    expect(headerSubject()!.textContent).toBe(about("Mia Chen"));
    await act(async () => {
      composer()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
      byText(M.send)!.click();
    });
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it("a thread read that WITHHOLDS the history renders the explained note and no cutoff, from the read alone", async () => {
    listThread.mockResolvedValue({ status: "success", data: { messages: [], access: ABSENT } });
    await render();
    expect(document.body.querySelector('[data-history="withheld"]')).toBeTruthy();
    expect(cutoffLine()).toBeNull();
    expect(text()).not.toContain(M.today);
    expect(banner()!.textContent).toContain(M.states.expiredTitle);
    expect(composer()!.disabled).toBe(true);
  });

  it("a thread read with no `access` (older service) and a current row claims nothing: composer live", async () => {
    await render();
    expect(banner()).toBeNull();
    expect(composer()!.disabled).toBe(false);
    expect(cutoffLine()).toBeNull();
  });
});

describe("RoleMessages — a lifted pause / pending block reopens the composer when a LATER list read says current (fix-3 / verifier F3)", () => {
  it("REGRESSION: 403 access_suspended, then the re-read returns the row CURRENT → the paused banner and the cutoff go, the composer reopens with the draft intact, and the transcript is re-read", async () => {
    // Every read yields fresh rows, as the transport's JSON parse does.
    listConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(CURRENT)] }));
    sendMessage.mockResolvedValueOnce(refusal403("access_suspended", { access: SUSPENDED }));
    await render();
    const threadReads = listThread.mock.calls.length;
    await compose("Of course!");
    await settle();
    expect(listConversations.mock.calls.length).toBeGreaterThan(1);
    expect(rowAccess()).toBeNull();
    expect(text()).not.toContain(M.states.pausedTitle);
    expect(cutoffLine()).toBeNull();
    expect(composer()!.disabled).toBe(false);
    expect(composer()!.value).toBe("Of course!");
    expect(composer()!.getAttribute("aria-describedby")).toBeNull();
    expect(listThread.mock.calls.length).toBeGreaterThan(threadReads);
    expect(persisted()).toHaveLength(1);
    expect(toast).not.toHaveBeenCalled();
  });

  it("control: the re-read still says SUSPENDED → the pause stays (pane and row agree)", async () => {
    let reads = 0;
    listConversations.mockImplementation(() => {
      reads += 1;
      return Promise.resolve({ status: "success", data: [convo(reads === 1 ? CURRENT : SUSPENDED)] });
    });
    sendMessage.mockResolvedValueOnce(refusal403("access_suspended", { access: SUSPENDED }));
    await render();
    await compose("Of course!");
    await settle();
    expect(rowAccess()!.getAttribute("data-row-access")).toBe("paused");
    expect(banner()!.textContent).toContain(M.states.pausedTitle);
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Of course!");
  });

  it("control: a FAILED re-read is not a later statement → the pause stays, with the cutoff from the 403 body", async () => {
    listThenFail([convo(CURRENT)]);
    sendMessage.mockResolvedValueOnce(refusal403("access_suspended", { access: SUSPENDED }));
    await render();
    await compose("Of course!");
    await settle();
    expect(banner()!.textContent).toContain(M.states.pausedTitle);
    expect(composer()!.disabled).toBe(true);
    expect(cutoffLine()).toBeTruthy();
    expect(stale()).toBeTruthy();
  });

  it("an END is immutable: 403 access_revoked stays closed even if a later row read says current", async () => {
    listConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(CURRENT)] }));
    sendMessage.mockResolvedValueOnce(refusal403("access_revoked", { access: REVOKED }));
    await render();
    await compose("Of course!");
    await settle();
    expect(listConversations.mock.calls.length).toBeGreaterThan(1);
    expect(banner()!.textContent).toContain(M.states.revokedTitle);
    expect(composer()!.disabled).toBe(true);
    expect(cutoffLine()).toBeTruthy();
  });
});

/** Fix round 4 (verify-3 F1–F3) on the role inbox. Read 1 labels the thread Mia; every later read labels it Theo and CURRENT. */
const relabelledCurrent = () => {
  let reads = 0;
  listConversations.mockImplementation(() => {
    reads += 1;
    return Promise.resolve({ status: "success", data: [convo(CURRENT, reads === 1 ? MIA : THEO)] });
  });
  return () => reads;
};
const tryAgain = () => byText(enMessages.common.actions.tryAgain);
const refresh = () => byText(M.states.refresh);

describe("RoleMessages — the 409 pin survives a later refusal of the same words (fix-4 / verifier F1)", () => {
  it("REGRESSION (verify-3 §5.1): 409 (pinned to Mia) → 403 access_suspended → a later read says current → composer live with the draft, the mismatch alert BACK naming Mia, and the next Send still carries Mia — never Theo", async () => {
    relabelledCurrent();
    sendMessage
      .mockResolvedValueOnce(MISMATCH)
      .mockResolvedValueOnce(refusal403("access_suspended", { access: SUSPENDED }))
      .mockResolvedValueOnce({ status: "success", data: PERSISTED });
    await render();
    await compose("Of course!");
    expect(text()).toContain(M.states.mismatchBody.replace("{child}", "Mia Chen"));
    expect(text()).toContain(M.about.replace("{child}", "Theo Chen"));
    expect(intents()).toEqual([MIA]);

    await act(async () => { byText(M.send)!.click(); });
    await settle();
    expect(intents()).toEqual([MIA, MIA]);
    expect(composer()!.disabled).toBe(false);
    expect(composer()!.value).toBe("Of course!");
    expect(text()).not.toContain(M.states.pausedTitle);
    expect(text()).toContain(M.states.mismatchBody.replace("{child}", "Mia Chen"));

    await act(async () => { byText(M.send)!.click(); });
    await settle();
    expect(intents()).toEqual([MIA, MIA, MIA]);
    expect(persisted()).toHaveLength(2);
    expect(composer()!.value).toBe("");
    expect(text()).not.toContain(M.states.mismatchTitle);
    expect(toast).not.toHaveBeenCalled();
  });

  it("control: 409 (pinned) → 403 access_revoked is an END — closed composer, revoked alert replacing the mismatch one, draft intact, Enter and click send nothing, later current reads leave it closed", async () => {
    relabelledCurrent();
    sendMessage.mockResolvedValueOnce(MISMATCH).mockResolvedValueOnce(refusal403("access_revoked", { access: REVOKED }));
    await render();
    await compose("Of course!");
    await act(async () => { byText(M.send)!.click(); });
    await settle();
    expect(intents()).toEqual([MIA, MIA]);
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Of course!");
    expect(banner()!.getAttribute("role")).toBe("alert");
    expect(banner()!.textContent).toContain(M.states.revokedTitle);
    expect(text()).not.toContain(M.states.mismatchTitle);
    expect(cutoffLine()).toBeTruthy();
    await act(async () => {
      composer()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
      byText(M.send)!.click();
    });
    await settle();
    expect(sendMessage).toHaveBeenCalledTimes(2);
    expect(persisted()).toHaveLength(1);
    expect(composer()!.disabled).toBe(true);
  });
});

describe("RoleMessages — the thread read is held through a FAILED re-read (fix-4 / verifier F3)", () => {
  it("REGRESSION: 403 access_suspended → the list re-read says current (pause lifted) but the thread re-read FAILS → the transcript the teacher had stays (no error state), a stale banner offers Refresh, the composer is live with the draft; Refresh re-reads", async () => {
    listConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(CURRENT)] }));
    let threadReads = 0;
    listThread.mockImplementation(() => {
      threadReads += 1;
      return Promise.resolve(threadReads === 1 ? { status: "success", data: { messages: HISTORY, access: null } } : LIST_FAILED);
    });
    sendMessage.mockResolvedValueOnce(refusal403("access_suspended", { access: SUSPENDED }));
    await render();
    await compose("Of course!");
    await settle();
    expect(threadReads).toBeGreaterThan(1);
    expect(text()).toContain("Thanks for the update on Mia.");
    expect(tryAgain()).toBeNull();
    expect(stale()).toBeTruthy();
    expect(refresh()).toBeTruthy();
    expect(composer()!.disabled).toBe(false);
    expect(composer()!.value).toBe("Of course!");
    expect(persisted()).toHaveLength(1);
    const before = threadReads;
    await act(async () => { refresh()!.click(); });
    await settle();
    expect(threadReads).toBe(before + 1);
  });

  it("after a 409 a NEWER row that says SUSPENDED is checked against a fresh thread read; when that re-read FAILS the transcript and the mismatch alert stay under a stale banner, and Refresh — answered SUSPENDED — closes the composer with the paused status and the cutoff from the read", async () => {
    let reads = 0;
    listConversations.mockImplementation(() => {
      reads += 1;
      return Promise.resolve({ status: "success", data: [convo(reads === 1 ? CURRENT : SUSPENDED)] });
    });
    let threadReads = 0;
    listThread.mockImplementation(() => {
      threadReads += 1;
      if (threadReads === 1) return Promise.resolve({ status: "success", data: { messages: HISTORY, access: CURRENT } });
      if (threadReads === 2) return Promise.resolve(LIST_FAILED);
      return Promise.resolve({ status: "success", data: { messages: HISTORY, access: SUSPENDED } });
    });
    sendMessage.mockResolvedValueOnce(MISMATCH);
    await render();
    await compose("Of course!");
    await settle();
    await settle();
    expect(reads).toBe(2);
    expect(threadReads).toBe(2);
    expect(text()).toContain("Thanks for the update on Mia.");
    expect(tryAgain()).toBeNull();
    expect(stale()).toBeTruthy();
    expect(text()).toContain(M.states.mismatchTitle);
    expect(composer()!.value).toBe("Of course!");
    await act(async () => { refresh()!.click(); });
    await settle();
    expect(threadReads).toBe(3);
    expect(stale()).toBeNull();
    expect(banner()!.textContent).toContain(M.states.pausedTitle);
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Of course!");
    expect(cutoffLine()).toBeTruthy();
    expect(text()).toContain(M.states.mismatchTitle);
  });

  it("a FIRST load that fails still renders the error state (nothing held to fall back on)", async () => {
    listThread.mockResolvedValue(LIST_FAILED);
    await render();
    expect(tryAgain()).toBeTruthy();
    expect(stale()).toBeNull();
  });
});

describe("RoleMessages — read-path precedence between the list row and the thread read (fix-4 / verifier F2)", () => {
  it("REGRESSION (verify-3 §5.2): a SUSPENDED row over a LATER thread read that says current → composer live, no banner, no cutoff, no re-read", async () => {
    listConversations.mockResolvedValue({ status: "success", data: [convo(SUSPENDED)] });
    listThread.mockResolvedValue({ status: "success", data: { messages: HISTORY, access: CURRENT } });
    await render();
    expect(composer()!.disabled).toBe(false);
    expect(banner()).toBeNull();
    expect(cutoffLine()).toBeNull();
    expect(listThread).toHaveBeenCalledTimes(1);
    // The row's own badge is the list read's statement and stays until the next list read.
    expect(rowAccess()!.getAttribute("data-row-access")).toBe("paused");
  });

  it("control: an END on the row is immutable — a thread read that says current never reopens it", async () => {
    listConversations.mockResolvedValue({ status: "success", data: [convo(REVOKED)] });
    listThread.mockResolvedValue({ status: "success", data: { messages: HISTORY, access: CURRENT } });
    await render();
    expect(composer()!.disabled).toBe(true);
    expect(banner()!.textContent).toContain(M.states.revokedTitle);
    expect(cutoffLine()).toBeTruthy();
  });

  it("a 403 re-reads the thread ALONGSIDE the list", async () => {
    listConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(SUSPENDED)] }));
    sendMessage.mockResolvedValueOnce(refusal403("access_suspended", { access: SUSPENDED }));
    listConversations.mockResolvedValueOnce({ status: "success", data: [convo(CURRENT)] });
    await render();
    const threadReads = listThread.mock.calls.length;
    await compose("Of course!");
    await settle();
    expect(listThread.mock.calls.length).toBeGreaterThan(threadReads);
    expect(banner()!.textContent).toContain(M.states.pausedTitle);
    expect(composer()!.disabled).toBe(true);
  });
});

describe("RoleMessages — a transient block ends only on a list read that lands AFTER the refusal (fix-5 / verifier round-4 F1)", () => {
  function deferred<T>() {
    let resolve!: (v: T) => void;
    const promise = new Promise<T>((res) => { resolve = res; });
    return { promise, resolve };
  }
  /** Read 1 on open; read 2 DEFERRED (the 409's re-read, issued BEFORE the next send); later reads = the refusal's own. */
  function wire() {
    const list2 = deferred<unknown>();
    const laterLists = deferred<unknown>();
    const laterThreads = deferred<unknown>();
    let reads = 0;
    listConversations.mockImplementation(() => {
      reads += 1;
      if (reads === 1) return Promise.resolve({ status: "success", data: [convo(CURRENT)] });
      if (reads === 2) return list2.promise;
      return laterLists.promise;
    });
    let threadReads = 0;
    listThread.mockImplementation(() => {
      threadReads += 1;
      return threadReads === 1 ? Promise.resolve({ status: "success", data: { messages: HISTORY, access: CURRENT } }) : laterThreads.promise;
    });
    const send2 = deferred<unknown>();
    sendMessage.mockResolvedValueOnce(MISMATCH).mockImplementationOnce(() => send2.promise);
    return { list2, laterLists, laterThreads, send2, reads: () => reads };
  }
  async function refuseAfterOlderRead(w: ReturnType<typeof wire>) {
    await compose("Of course!");
    expect(text()).toContain(M.states.mismatchTitle);
    expect(w.reads()).toBe(2);
    await act(async () => { byText(M.send)!.click(); });
    await settle();
    expect(sendMessage).toHaveBeenCalledTimes(2);
    await act(async () => { w.list2.resolve({ status: "success", data: [convo(CURRENT)] }); });
    await settle();
    await act(async () => { w.send2.resolve(refusal403("access_suspended", { access: SUSPENDED })); });
    await settle();
  }

  it("REGRESSION (verify-4 §5.1): 409 (list re-read in flight) → Send again → that OLDER read resolves current → 403 access_suspended → closed composer, paused status, draft kept, cutoff from the 403 body, focus on the banner, the pin carried", async () => {
    const w = wire();
    await render();
    await refuseAfterOlderRead(w);
    expect(w.reads()).toBe(3);
    expect(composer()!.value).toBe("Of course!");
    expect(composer()!.disabled).toBe(true);
    expect(banner()!.textContent).toContain(M.states.pausedTitle);
    expect(banner()!.getAttribute("role")).toBe("status");
    expect(cutoffLine()).toBeTruthy();
    expect(document.activeElement).toBe(banner());
    expect(intents()).toEqual([MIA, MIA]);
  });

  it("the refusal's OWN re-reads — landing AFTER it and saying current — still end the pause: composer live with the draft, the mismatch alert BACK (pin restored), no paused status, no cutoff", async () => {
    const w = wire();
    await render();
    await refuseAfterOlderRead(w);
    expect(composer()!.disabled).toBe(true);
    await act(async () => {
      w.laterThreads.resolve({ status: "success", data: { messages: HISTORY, access: CURRENT } });
      w.laterLists.resolve({ status: "success", data: [convo(CURRENT)] });
    });
    await settle();
    await settle();
    expect(composer()!.disabled).toBe(false);
    expect(composer()!.value).toBe("Of course!");
    expect(text()).toContain(M.states.mismatchTitle);
    expect(text()).not.toContain(M.states.pausedTitle);
    expect(cutoffLine()).toBeNull();
    // Still pinned: a further Send carries Mia.
    await act(async () => { byText(M.send)!.click(); });
    await settle();
    expect(intents()).toEqual([MIA, MIA, MIA]);
  });
});

describe("RoleMessages — a composer that closes under the reader's focus hands the keyboard to the banner (fix-5 / verifier round-4 F2)", () => {
  it("REGRESSION (verify-4 §5.2 twin): 409 (the keyboard returns to the composer) → the 409's list re-read returns the row REVOKED → composer closed, draft intact, mismatch still explained, focus on the revoked alert — not dropped on the body", async () => {
    let reads = 0;
    listConversations.mockImplementation(() => {
      reads += 1;
      return Promise.resolve({ status: "success", data: [convo(reads === 1 ? CURRENT : REVOKED)] });
    });
    sendMessage.mockResolvedValueOnce(MISMATCH);
    await render();
    await compose("Of course!");
    await settle();
    expect(reads).toBe(2);
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Of course!");
    expect(banner()!.textContent).toContain(M.states.revokedTitle);
    expect(banner()!.getAttribute("role")).toBe("alert");
    expect(text()).toContain(M.states.mismatchTitle);
    expect(document.activeElement).toBe(banner());
    expect(persisted()).toHaveLength(1);
  });

  it("the stale banner's Refresh returning the row EXPIRED while the keyboard is in the composer (no refusal held) closes it and the banner takes the focus; with the keyboard elsewhere nothing is stolen", async () => {
    // Read 1 current; read 2 (a 409's re-read) FAILS → stale list; read 3 (Refresh) → EXPIRED.
    let reads = 0;
    listConversations.mockImplementation(() => {
      reads += 1;
      if (reads === 1) return Promise.resolve({ status: "success", data: [convo(CURRENT)] });
      if (reads === 2) return Promise.resolve({ status: "error", error: { code: "SVC_503", message: "comms request failed", ref: "AIVO-SVC-503" } });
      return Promise.resolve({ status: "success", data: [convo(EXPIRED)] });
    });
    sendMessage.mockResolvedValueOnce(MISMATCH);
    await render();
    await compose("Of course!");
    await settle();
    expect(text()).toContain(M.states.staleTitle);
    // The reader clears the box (the 409 ends) and starts typing again.
    type(composer()!, "");
    expect(text()).not.toContain(M.states.mismatchTitle);
    type(composer()!, "New words.");
    act(() => composer()!.focus());
    expect(document.activeElement).toBe(composer());
    await act(async () => { byText(M.states.refresh)!.click(); });
    await settle();
    expect(reads).toBe(3);
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("New words.");
    expect(banner()!.textContent).toContain(M.states.expiredTitle);
    expect(document.activeElement).toBe(banner());

    // Fresh mount: the same, with the keyboard on the search box → not stolen.
    await act(async () => root!.unmount());
    root = null;
    container?.remove();
    reads = 0;
    sendMessage.mockResolvedValueOnce(MISMATCH);
    await render();
    await compose("Of course!");
    await settle();
    type(composer()!, "");
    const search = document.body.querySelector(`input[aria-label="${M.search}"]`) as HTMLInputElement;
    act(() => search.focus());
    await act(async () => { byText(M.states.refresh)!.click(); });
    await settle();
    expect(composer()!.disabled).toBe(true);
    expect(document.activeElement).toBe(search);
  });
});

/**
 * Fix round 6 (verifier round-5 F2): a transient block that LIFTS unmounts
 * the banner the 403 parked the keyboard on; the keyboard goes to the
 * reopened composer holding the draft unless the reader moved it elsewhere.
 */
describe("RoleMessages — a lifted block hands the keyboard to the reopened composer (fix-6 / verifier round-5 F2)", () => {
  function deferred<T>() {
    let resolve!: (v: T) => void;
    const promise = new Promise<T>((res) => { resolve = res; });
    return { promise, resolve };
  }
  /** List read 1 on open (CURRENT); every later list read answered by `later`. Thread reads say CURRENT. */
  function wire(later: { promise: Promise<unknown> }) {
    let reads = 0;
    listConversations.mockImplementation(() => {
      reads += 1;
      return reads === 1 ? Promise.resolve({ status: "success", data: [convo(CURRENT)] }) : later.promise;
    });
    listThread.mockImplementation(() => Promise.resolve({ status: "success", data: { messages: HISTORY, access: CURRENT } }));
    return () => reads;
  }

  it("REGRESSION (verify-5 shell twin): 403 access_suspended parks the keyboard on the paused banner → the refusal's own list re-read says CURRENT → composer live with the draft and the keyboard IN it, not on <body>", async () => {
    const later = deferred<unknown>();
    const reads = wire(later);
    sendMessage.mockResolvedValueOnce(refusal403("access_suspended", { access: SUSPENDED }));
    await render();
    type(composer()!, "Of course!");
    act(() => composer()!.focus());
    await act(async () => { byText(M.send)!.click(); });
    await settle();
    expect(reads()).toBe(2);
    expect(composer()!.disabled).toBe(true);
    expect(banner()!.textContent).toContain(M.states.pausedTitle);
    expect(document.activeElement).toBe(banner());

    await act(async () => { later.resolve({ status: "success", data: [convo(CURRENT)] }); });
    await settle();
    await settle();
    expect(composer()!.disabled).toBe(false);
    expect(composer()!.value).toBe("Of course!");
    expect(composer()!.getAttribute("aria-describedby")).toBeNull();
    expect(text()).not.toContain(M.states.pausedTitle);
    expect(document.activeElement).toBe(composer());
    expect(persisted()).toHaveLength(1);
    expect(toast).not.toHaveBeenCalled();
  });

  it("control: the reader moved the keyboard to the search box while paused → the lift reopens the composer and steals nothing", async () => {
    const later = deferred<unknown>();
    wire(later);
    sendMessage.mockResolvedValueOnce(refusal403("access_suspended", { access: SUSPENDED }));
    await render();
    type(composer()!, "Of course!");
    await act(async () => { byText(M.send)!.click(); });
    await settle();
    expect(document.activeElement).toBe(banner());
    const search = document.body.querySelector(`input[aria-label="${M.search}"]`) as HTMLInputElement;
    act(() => search.focus());
    expect(document.activeElement).toBe(search);

    await act(async () => { later.resolve({ status: "success", data: [convo(CURRENT)] }); });
    await settle();
    await settle();
    expect(composer()!.disabled).toBe(false);
    expect(composer()!.value).toBe("Of course!");
    expect(document.activeElement).toBe(search);
  });

  it("pinned variant: 409 → 403 suspended (keyboard on the ACCESS banner, the one the input points at) → list CURRENT → composer live, keyboard in it, mismatch alert back, next Send still Mia", async () => {
    const later = deferred<unknown>();
    wire(later);
    sendMessage.mockResolvedValueOnce(MISMATCH).mockResolvedValueOnce(refusal403("access_suspended", { access: SUSPENDED }));
    await render();
    await compose("Of course!");
    expect(text()).toContain(M.states.mismatchTitle);
    await act(async () => { byText(M.send)!.click(); });
    await settle();
    expect(intents()).toEqual([MIA, MIA]);
    expect(composer()!.disabled).toBe(true);
    expect(banner()!.textContent).toContain(M.states.pausedTitle);
    expect(document.activeElement).toBe(banner());

    await act(async () => { later.resolve({ status: "success", data: [convo(CURRENT)] }); });
    await settle();
    await settle();
    expect(composer()!.disabled).toBe(false);
    expect(composer()!.value).toBe("Of course!");
    expect(text()).toContain(M.states.mismatchTitle);
    expect(text()).not.toContain(M.states.pausedTitle);
    expect(document.activeElement).toBe(composer());
    sendMessage.mockResolvedValueOnce(MISMATCH);
    await act(async () => { byText(M.send)!.click(); });
    await settle();
    expect(intents()).toEqual([MIA, MIA, MIA]);
    expect(persisted()).toHaveLength(1);
  });
});

/**
 * Fix round 7 (verifier round-6 F1): the box while a send is IN FLIGHT. This
 * surface has no pending bubble — the words stay in the LIVE box (Send alone
 * is held) and a reader may start the next thought after them meanwhile, so
 * the 201 removes exactly the words it accepted (the box as it was when Send
 * was pressed) and keeps whatever was typed after them; a box the reader
 * rewrote is left as they left it; a failure never touches the box.
 */
describe("RoleMessages — the box while a send is in flight (fix-7 / verifier round-6 F1)", () => {
  function deferred<T>() {
    let resolve!: (v: T) => void;
    const promise = new Promise<T>((r) => { resolve = r; });
    return { promise, resolve };
  }

  it("REGRESSION (verify-6 probe M): the box stays live during the flight; the 201 removes exactly the sent words and keeps what was typed after them", async () => {
    const d = deferred<unknown>();
    sendMessage.mockImplementationOnce(() => d.promise);
    await render();
    type(composer()!, "Of course!");
    await act(async () => { byText(M.send)!.click(); });
    await settle();
    expect(byText(M.send)!.disabled).toBe(true);
    expect(composer()!.disabled).toBe(false);
    expect(composer()!.readOnly).toBe(false);
    expect(composer()!.value).toBe("Of course!");
    type(composer()!, "Of course! And thanks for the note.");
    // Enter while in flight sends nothing more.
    act(() => { composer()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); });
    await settle();
    expect(sendMessage).toHaveBeenCalledTimes(1);

    await act(async () => { d.resolve({ status: "success", data: PERSISTED }); });
    await settle();
    expect(persisted()).toHaveLength(2);
    expect(sendMessage.mock.calls[0][1]).toBe("Of course!");
    expect(composer()!.value).toBe("And thanks for the note.");
    expect(byText(M.send)!.disabled).toBe(false);
    expect(toast).not.toHaveBeenCalled();
  });

  it("an untouched box empties on the 201; a box the reader rewrote during the flight is kept whole (the sent words are in the transcript)", async () => {
    const first = deferred<unknown>();
    const second = deferred<unknown>();
    sendMessage.mockImplementationOnce(() => first.promise).mockImplementationOnce(() => second.promise);
    await render();
    type(composer()!, "Of course!");
    await act(async () => { byText(M.send)!.click(); });
    await settle();
    await act(async () => { first.resolve({ status: "success", data: PERSISTED }); });
    await settle();
    expect(composer()!.value).toBe("");
    expect(persisted()).toHaveLength(2);

    type(composer()!, "Sure.");
    await act(async () => { byText(M.send)!.click(); });
    await settle();
    // Edited in place while in flight: no word boundary after the sent words.
    type(composer()!, "Sure, see you Thursday.");
    await act(async () => { second.resolve({ status: "success", data: { ...PERSISTED, id: "m-3", body: "Sure." } }); });
    await settle();
    expect(persisted()).toHaveLength(3);
    expect(sendMessage.mock.calls[1][1]).toBe("Sure.");
    expect(composer()!.value).toBe("Sure, see you Thursday.");
  });

  it("a transport failure during which the reader kept typing leaves the box exactly as they left it", async () => {
    const d = deferred<unknown>();
    sendMessage.mockImplementationOnce(() => d.promise);
    await render();
    type(composer()!, "Of course!");
    await act(async () => { byText(M.send)!.click(); });
    await settle();
    type(composer()!, "Of course! And thanks for the note.");
    await act(async () => { d.resolve({ status: "error", error: { code: "SERVICE_UNREACHABLE", message: "" } }); });
    await settle();
    expect(toast).toHaveBeenCalledTimes(1);
    expect(composer()!.value).toBe("Of course! And thanks for the note.");
    expect(composer()!.disabled).toBe(false);
    expect(persisted()).toHaveLength(1);
  });
});

/**
 * Fix round 8 (verifier round-7 F1): the 201's boundary is the end of the
 * SENT words (`draft.trim()`, what went on the wire), never the raw box. A
 * box that ended in a space when Send was pressed, then typed into during the
 * flight, must lose exactly the accepted words — a box that still starts
 * with them is one Send away from sending them twice.
 */
describe("RoleMessages — the 201 removes the SENT words whatever whitespace the box had at Send time (fix-8 / verifier round-7 F1)", () => {
  function deferred<T>() {
    let resolve!: (v: T) => void;
    const promise = new Promise<T>((r) => { resolve = r; });
    return { promise, resolve };
  }

  it("REGRESSION (verify-7 probe R1): a trailing space at Send time, typing during the flight — the 201 leaves only the new thought and the next Send does not carry the accepted words", async () => {
    const d = deferred<unknown>();
    sendMessage.mockImplementationOnce(() => d.promise);
    await render();
    type(composer()!, "Of course! ");
    await act(async () => { byText(M.send)!.click(); });
    await settle();
    expect(sendMessage.mock.calls[0][1]).toBe("Of course!");
    type(composer()!, "Of course! And thanks for the note.");
    await act(async () => { d.resolve({ status: "success", data: PERSISTED }); });
    await settle();
    expect(persisted()).toHaveLength(2);
    expect(composer()!.value).toBe("And thanks for the note.");

    sendMessage.mockResolvedValueOnce({ status: "success", data: { ...PERSISTED, id: "m-3", body: "And thanks for the note." } });
    await act(async () => { byText(M.send)!.click(); });
    await settle();
    expect(sendMessage).toHaveBeenCalledTimes(2);
    expect(sendMessage.mock.calls[1][1]).toBe("And thanks for the note.");
    expect(persisted()).toHaveLength(3);
    expect(composer()!.value).toBe("");
    expect(toast).not.toHaveBeenCalled();
  });

  it("leading and trailing whitespace at Send time: an untouched box empties on the 201; one typed into keeps only what followed the sent words", async () => {
    const first = deferred<unknown>();
    const second = deferred<unknown>();
    sendMessage.mockImplementationOnce(() => first.promise).mockImplementationOnce(() => second.promise);
    await render();
    type(composer()!, "  Of course!  ");
    await act(async () => { byText(M.send)!.click(); });
    await settle();
    expect(sendMessage.mock.calls[0][1]).toBe("Of course!");
    await act(async () => { first.resolve({ status: "success", data: PERSISTED }); });
    await settle();
    expect(composer()!.value).toBe("");
    expect(persisted()).toHaveLength(2);

    type(composer()!, " Sure. ");
    await act(async () => { byText(M.send)!.click(); });
    await settle();
    expect(sendMessage.mock.calls[1][1]).toBe("Sure.");
    // The reader trims the leading space away and keeps typing after the one they had.
    type(composer()!, "Sure. See you Thursday.");
    await act(async () => { second.resolve({ status: "success", data: { ...PERSISTED, id: "m-3", body: "Sure." } }); });
    await settle();
    expect(persisted()).toHaveLength(3);
    expect(composer()!.value).toBe("See you Thursday.");
  });

  it("control: the sent words edited in place (no boundary) or replaced during the flight are still kept whole after the 201", async () => {
    const first = deferred<unknown>();
    const second = deferred<unknown>();
    sendMessage.mockImplementationOnce(() => first.promise).mockImplementationOnce(() => second.promise);
    await render();
    type(composer()!, "Sure. ");
    await act(async () => { byText(M.send)!.click(); });
    await settle();
    expect(sendMessage.mock.calls[0][1]).toBe("Sure.");
    type(composer()!, "Sure, see you Thursday.");
    await act(async () => { first.resolve({ status: "success", data: { ...PERSISTED, body: "Sure." } }); });
    await settle();
    expect(persisted()).toHaveLength(2);
    expect(composer()!.value).toBe("Sure, see you Thursday.");

    type(composer()!, "Thanks! ");
    await act(async () => { byText(M.send)!.click(); });
    await settle();
    expect(sendMessage.mock.calls[1][1]).toBe("Thanks!");
    type(composer()!, "A different thought.");
    await act(async () => { second.resolve({ status: "success", data: { ...PERSISTED, id: "m-3", body: "Thanks!" } }); });
    await settle();
    expect(persisted()).toHaveLength(3);
    expect(composer()!.value).toBe("A different thought.");
    expect(toast).not.toHaveBeenCalled();
  });
});

/* ------------------------------------------------------------------------- */
/* Fix round 9 — verifier round-8 F1: a withheld history shows NO bubble      */
/* ------------------------------------------------------------------------- */

const REVOKED_WITHHELD = access("ended", "access_revoked", { historyWithheld: true });
const SUSPENDED_WITHHELD = access("suspended", "access_suspended", { historyWithheld: true });
const withheldNote = () => document.body.querySelector('[data-history="withheld"]') as HTMLElement | null;
function holdOnce<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((res) => { resolve = res; });
  return { promise, resolve };
}

describe("RoleMessages — a withheld history renders NO bubble beneath the note (fix-9 / verifier round-8 F1)", () => {
  it("REGRESSION (verify-8 probe Q3 twin): a row comms-svc returned on a 201 this session is not rendered once the deciding statement withholds the history — note, closed composer and draft stand", async () => {
    sendMessage
      .mockResolvedValueOnce({ status: "success", data: PERSISTED })
      .mockResolvedValueOnce(refusal403("access_revoked", { access: REVOKED_WITHHELD }));
    await render();
    await compose("Of course!");
    expect(persisted()).toHaveLength(2);
    listConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(REVOKED_WITHHELD)] }));
    listThread.mockImplementation(() => Promise.resolve({ status: "success", data: { messages: [], access: REVOKED_WITHHELD } }));
    await compose("One more thing.");
    await settle();
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("One more thing.");
    expect(banner()!.getAttribute("role")).toBe("alert");
    expect(banner()!.textContent).toContain(M.states.revokedTitle);
    // fix-10 / verifier round-9 F1: no promise about reading a withheld history.
    expect(banner()!.querySelector("p")!.textContent).toBe(M.states.revokedBodyWithheld);
    expect(text()).not.toContain(M.states.revokedBody);
    const note = withheldNote();
    expect(note).not.toBeNull();
    expect(note!.getAttribute("role")).toBe("status");
    expect(note!.textContent).toContain(M.states.historyWithheldBody);
    expect(cutoffLine()).toBeNull();
    expect(text()).not.toContain(M.today);
    expect(persisted()).toHaveLength(0);
    expect(text()).not.toContain("Of course!");
    expect(text()).not.toContain("Thanks for the update on Mia.");
    expect(sendMessage).toHaveBeenCalledTimes(2);
    expect(toast).not.toHaveBeenCalled();
    // Child + recipients stay explicit while nothing is shown.
    expect(headerSubject()!.textContent).toBe(about("Mia Chen"));
    expect(composerSubject()!.textContent).toBe(about("Mia Chen"));
  });

  it("a 403 whose body WITHHOLDS while both re-reads FAIL: the transcript held through the failure is not rendered under the note either (stale banner still offered)", async () => {
    listThenFail([convo(CURRENT)]);
    let threadReads = 0;
    listThread.mockImplementation(() => {
      threadReads += 1;
      return Promise.resolve(threadReads === 1 ? { status: "success", data: { messages: HISTORY, access: CURRENT } } : LIST_FAILED);
    });
    sendMessage.mockResolvedValueOnce(refusal403("access_absent", { access: ABSENT }));
    await render();
    expect(persisted()).toHaveLength(1);
    await compose("Of course!");
    await settle();
    expect(threadReads).toBeGreaterThan(1);
    expect(banner()!.textContent).toContain(M.states.expiredTitle);
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Of course!");
    expect(withheldNote()).toBeTruthy();
    expect(cutoffLine()).toBeNull();
    expect(stale()).not.toBeNull();
    // fix-10 / verifier round-9 F2: beside a CLOSED composer the transcript's
    // stale banner asks for the refresh alone — never "before replying" (the
    // thread pane is the access banner's parent; the list pane's own stale
    // banner is the list's).
    const pane = banner()!.parentElement!;
    expect(pane.textContent).toContain(M.states.staleBodyClosed);
    expect(pane.textContent).not.toContain(M.states.staleBody);
    expect(persisted()).toHaveLength(0);
    expect(text()).not.toContain("Thanks for the update on Mia.");
    expect(text()).not.toContain(M.today);
  });

  it("a withheld PAUSE that lifts: nothing was thrown away, only not shown — the later current read brings the transcript (incl. this session's 201 row, deduped) back with a live composer", async () => {
    sendMessage
      .mockResolvedValueOnce({ status: "success", data: PERSISTED })
      .mockResolvedValueOnce(refusal403("access_suspended", { access: SUSPENDED_WITHHELD }));
    await render();
    await compose("Of course!");
    expect(persisted()).toHaveLength(2);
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
    expect(text()).not.toContain("Of course!");
    await act(async () => {
      list.resolve({ status: "success", data: [convo(CURRENT)] });
      read.resolve({ status: "success", data: { messages: [...HISTORY, PERSISTED], access: CURRENT } });
    });
    await settle();
    expect(withheldNote()).toBeNull();
    expect(composer()!.disabled).toBe(false);
    expect(composer()!.value).toBe("One more thing.");
    expect(composer()!.getAttribute("aria-describedby")).toBeNull();
    expect(text()).not.toContain(M.states.pausedTitle);
    expect(persisted()).toHaveLength(2);
    expect(text()).toContain("Of course!");
    expect(text()).toContain("Thanks for the update on Mia.");
    expect(sendMessage).toHaveBeenCalledTimes(2);
  });
});

/* ------------------------------------------------------------------------- */
/* Fix round 10 — verifier round-9 F1 / F2: the WORDS around a withheld       */
/* history make no promise the screen does not keep                          */
/* ------------------------------------------------------------------------- */

const PENDING_WITHHELD = access("pending", "access_pending", { historyWithheld: true });
const PROMISES_READABLE_HISTORY = /you can (still )?read/i;
const bannerBodyText = () => banner()!.querySelector("p")!.textContent;
/** The thread pane: the access banner's parent (the list pane has its own stale banner). */
const threadPane = () => banner()!.parentElement!;

describe("RoleMessages — withheld-aware copy: the access banner and the withheld note (fix-10 / verifier round-9 F1, F2)", () => {
  it("REGRESSION (verify-9 probe Q-V1 twin): a PAUSED caseload with no stamp — the paused status banner drops the promise, the note says the access was paused (never that it ended), the child stays explicit", async () => {
    listConversations.mockResolvedValue({ status: "success", data: [convo(SUSPENDED_WITHHELD)] });
    listThread.mockResolvedValue({ status: "success", data: { messages: [], access: SUSPENDED_WITHHELD } });
    await render();
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.placeholder).toBe(M.states.composerOff);
    expect(banner()!.getAttribute("role")).toBe("status");
    expect(banner()!.textContent).toContain(M.states.pausedTitle);
    expect(bannerBodyText()).toBe(M.states.pausedBodyWithheld);
    expect(text()).not.toContain(M.states.pausedBody);
    expect(banner()!.textContent).not.toMatch(PROMISES_READABLE_HISTORY);
    const note = withheldNote();
    expect(note!.getAttribute("role")).toBe("status");
    expect(note!.textContent).toContain(M.states.historyWithheldBodyPaused);
    expect(text()).not.toContain(M.states.historyWithheldBody);
    expect(note!.textContent).not.toMatch(/\bended\b/i);
    expect(cutoffLine()).toBeNull();
    expect(text()).not.toContain(M.today);
    expect(persisted()).toHaveLength(0);
    expect(headerSubject()!.textContent).toBe(about("Mia Chen"));
    expect(document.body.querySelector('[data-row-access="paused"]')).not.toBeNull();
    expect(sendMessage).not.toHaveBeenCalled();
    expect(toast).not.toHaveBeenCalled();
  });

  it("a waiting invitation with no stamp: pending status banner without the promise; the note names the invitation, never an end or a pause", async () => {
    listConversations.mockResolvedValue({ status: "success", data: [convo(PENDING_WITHHELD)] });
    listThread.mockResolvedValue({ status: "success", data: { messages: [], access: PENDING_WITHHELD } });
    await render();
    expect(composer()!.disabled).toBe(true);
    expect(banner()!.getAttribute("role")).toBe("status");
    expect(banner()!.textContent).toContain(M.states.pendingTitle);
    expect(bannerBodyText()).toBe(M.states.pendingBodyWithheld);
    expect(text()).not.toContain(M.states.pendingBody);
    expect(banner()!.textContent).not.toMatch(PROMISES_READABLE_HISTORY);
    expect(withheldNote()!.textContent).toContain(M.states.historyWithheldBodyPending);
    expect(text()).not.toContain(M.states.historyWithheldBody);
    expect(text()).not.toContain(M.states.historyWithheldBodyPaused);
    expect(withheldNote()!.textContent).not.toMatch(/\bended\b/i);
    expect(cutoffLine()).toBeNull();
    expect(document.body.querySelector('[data-row-access="pending"]')).not.toBeNull();
  });

  it("the withheld words follow the refused send's own 403 body while the re-reads are in flight, and go when the pause lifts", async () => {
    sendMessage.mockResolvedValueOnce(refusal403("access_suspended", { access: SUSPENDED_WITHHELD }));
    await render();
    const list = holdOnce<unknown>();
    const read = holdOnce<unknown>();
    listConversations.mockImplementationOnce(() => list.promise as Promise<never>);
    listThread.mockImplementationOnce(() => read.promise as Promise<never>);
    await compose("Of course!");
    await settle();
    expect(composer()!.disabled).toBe(true);
    expect(bannerBodyText()).toBe(M.states.pausedBodyWithheld);
    expect(withheldNote()!.textContent).toContain(M.states.historyWithheldBodyPaused);
    expect(text()).not.toContain(M.states.historyWithheldBody);
    await act(async () => {
      list.resolve({ status: "success", data: [convo(CURRENT)] });
      read.resolve({ status: "success", data: { messages: HISTORY, access: CURRENT } });
    });
    await settle();
    expect(withheldNote()).toBeNull();
    expect(text()).not.toContain(M.states.pausedBodyWithheld);
    expect(composer()!.disabled).toBe(false);
    expect(composer()!.value).toBe("Of course!");
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });

  it("control — a BOUNDED end keeps the promise it can keep: revoked body with 'you can still read', cutoff line, transcript, no withheld note", async () => {
    listConversations.mockResolvedValue({ status: "success", data: [convo(REVOKED)] });
    await render();
    expect(bannerBodyText()).toBe(M.states.revokedBody);
    expect(banner()!.textContent).toMatch(PROMISES_READABLE_HISTORY);
    expect(withheldNote()).toBeNull();
    expect(cutoffLine()).not.toBeNull();
    expect(persisted()).toHaveLength(1);
  });

  it("control — the stale banner over a LIVE composer says 'before replying'; once a bounded 403 closes the composer under a failed thread re-read it asks for the refresh alone, and Refresh still re-reads", async () => {
    // A 409 re-reads the list; the newer row (a STAMPED pause) disagrees with the held
    // current read, so the thread is re-read once — and that re-read fails: stale banner
    // over a LIVE composer (the held read decides), mismatch alert beside it.
    let threadReads = 0;
    listThread.mockImplementation(() => {
      threadReads += 1;
      return Promise.resolve(threadReads === 1 ? { status: "success", data: { messages: HISTORY, access: CURRENT } } : LIST_FAILED);
    });
    await render();
    sendMessage.mockResolvedValueOnce(MISMATCH);
    listConversations.mockResolvedValue({ status: "success", data: [convo(SUSPENDED)] });
    await compose("Of course!");
    await settle();
    expect(threadReads).toBeGreaterThan(1);
    expect(composer()!.disabled).toBe(false);
    expect(text()).toContain(M.states.mismatchTitle);
    expect(stale()).not.toBeNull();
    expect(stale()!.textContent).toContain(M.states.staleBody);
    expect(text()).not.toContain(M.states.staleBodyClosed);
    sendMessage.mockResolvedValueOnce(refusal403("access_revoked", { access: REVOKED }));
    await compose("One more thing.");
    await settle();
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("One more thing.");
    expect(bannerBodyText()).toBe(M.states.revokedBody);
    expect(cutoffLine()).not.toBeNull();
    expect(threadPane().textContent).toContain(M.states.staleTitle);
    expect(threadPane().textContent).toContain(M.states.staleBodyClosed);
    expect(threadPane().textContent).not.toContain(M.states.staleBody);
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
/* note are picked from the SAME reason (the banner's `blockedReason`)       */
/* ------------------------------------------------------------------------- */

/** The race on the teacher inbox: a slow first read; type + Send; the read lands mid-flight withheld. */
async function raceIntoWithheldRead(readAccess: ConversationAccess) {
  const read = holdOnce<unknown>();
  listThread.mockImplementationOnce(() => read.promise as Promise<never>);
  const sendD = holdOnce<unknown>();
  sendMessage.mockImplementationOnce(() => sendD.promise as Promise<never>);
  await render();
  expect(composer()!.disabled).toBe(false);
  await compose("Of course!");
  await act(async () => { read.resolve({ status: "success", data: { messages: [], access: readAccess } }); });
  await settle();
  expect(composer()!.disabled).toBe(true);
  return sendD;
}
function holdRefusalReReads() {
  const list = holdOnce<unknown>();
  const thread = holdOnce<unknown>();
  listConversations.mockImplementationOnce(() => list.promise as Promise<never>);
  listThread.mockImplementationOnce(() => thread.promise as Promise<never>);
  return { list, thread };
}

describe("RoleMessages — the banner and the withheld note name ONE fact (fix-11 / verifier round-10 F1)", () => {
  it("REGRESSION (verify-10 probe Q-X1 twin): a PAUSED-withheld read mid-flight answered by a 403 END (access_absent, withheld), re-reads in flight — the expired alert sits over the END note, the child stays explicit, no toast", async () => {
    const sendD = await raceIntoWithheldRead(SUSPENDED_WITHHELD);
    expect(banner()!.textContent).toContain(M.states.pausedTitle);
    expect(withheldNote()!.textContent).toContain(M.states.historyWithheldBodyPaused);
    holdRefusalReReads();
    await act(async () => { sendD.resolve(refusal403("access_absent", { access: ABSENT })); });
    await settle();
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Of course!");
    expect(persisted()).toHaveLength(0);
    expect(cutoffLine()).toBeNull();
    const b = banner();
    expect(b!.getAttribute("role")).toBe("alert");
    expect(b!.textContent).toContain(M.states.expiredTitle);
    expect(bannerBodyText()).toBe(M.states.expiredBodyWithheld);
    expect(text()).not.toContain(M.states.pausedTitle);
    expect(headerSubject()!.textContent).toBe(about("Mia Chen"));
    const note = withheldNote();
    expect(note!.getAttribute("role")).toBe("status");
    expect(note!.textContent).toContain(M.states.historyWithheldBody);
    expect(note!.textContent).not.toContain(M.states.historyWithheldBodyPaused);
    expect(toast).not.toHaveBeenCalled();
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });

  it("the same race whose re-reads FAIL: the consistent pair stands under staleBodyClosed in the thread pane until a Refresh brings the end, which keeps it consistent", async () => {
    const sendD = await raceIntoWithheldRead(SUSPENDED_WITHHELD);
    const holds = holdRefusalReReads();
    await act(async () => { sendD.resolve(refusal403("access_absent", { access: ABSENT })); });
    await settle();
    await act(async () => { holds.list.resolve(LIST_FAILED); holds.thread.resolve(LIST_FAILED); });
    await settle();
    expect(composer()!.disabled).toBe(true);
    expect(threadPane().textContent).toContain(M.states.staleBodyClosed);
    expect(bannerBodyText()).toBe(M.states.expiredBodyWithheld);
    expect(withheldNote()!.textContent).toContain(M.states.historyWithheldBody);
    expect(withheldNote()!.textContent).not.toContain(M.states.historyWithheldBodyPaused);
    listConversations.mockResolvedValue({ status: "success", data: [convo(ABSENT)] });
    listThread.mockResolvedValue({ status: "success", data: { messages: [], access: ABSENT } });
    await act(async () => { byText(M.states.refresh)!.click(); });
    await settle();
    expect(bannerBodyText()).toBe(M.states.expiredBodyWithheld);
    expect(withheldNote()!.textContent).toContain(M.states.historyWithheldBody);
    expect(document.body.querySelector('[data-row-access="expired"]')).not.toBeNull();
    expect(composer()!.value).toBe("Of course!");
  });

  it("the reverse race: an END-withheld read mid-flight (access_absent) answered by a 403 PAUSE (withheld) — the paused status banner sits over the PAUSED note, nothing says ended", async () => {
    const sendD = await raceIntoWithheldRead(ABSENT);
    expect(banner()!.textContent).toContain(M.states.expiredTitle);
    expect(withheldNote()!.textContent).toContain(M.states.historyWithheldBody);
    holdRefusalReReads();
    await act(async () => { sendD.resolve(refusal403("access_suspended", { access: SUSPENDED_WITHHELD })); });
    await settle();
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Of course!");
    expect(banner()!.getAttribute("role")).toBe("status");
    expect(bannerBodyText()).toBe(M.states.pausedBodyWithheld);
    expect(text()).not.toContain(M.states.expiredTitle);
    const note = withheldNote();
    expect(note!.textContent).toContain(M.states.historyWithheldBodyPaused);
    expect(note!.textContent).not.toContain(M.states.historyWithheldBody);
    expect(note!.textContent).not.toMatch(/\bended\b/i);
    expect(cutoffLine()).toBeNull();
    expect(toast).not.toHaveBeenCalled();
  });

  it("control (verify-10 probe Q-X2 twin): the race answered by a PAUSE agrees with the paused read; the lifted pause takes the note away with the draft kept", async () => {
    const sendD = await raceIntoWithheldRead(SUSPENDED_WITHHELD);
    const holds = holdRefusalReReads();
    await act(async () => { sendD.resolve(refusal403("access_suspended", { access: SUSPENDED_WITHHELD })); });
    await settle();
    expect(banner()!.getAttribute("role")).toBe("status");
    expect(bannerBodyText()).toBe(M.states.pausedBodyWithheld);
    expect(withheldNote()!.textContent).toContain(M.states.historyWithheldBodyPaused);
    expect(withheldNote()!.textContent).not.toMatch(/\bended\b/i);
    await act(async () => {
      holds.list.resolve({ status: "success", data: [convo(CURRENT)] });
      holds.thread.resolve({ status: "success", data: { messages: HISTORY, access: CURRENT } });
    });
    await settle();
    expect(withheldNote()).toBeNull();
    expect(composer()!.disabled).toBe(false);
    expect(composer()!.value).toBe("Of course!");
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });
});

describe("RoleMessages — the withheld note under a not-permitted banner claims no end (fix-12 / verifier round-11 F1)", () => {
  it("REGRESSION (verify-11 probe Q-Y1 twin): a PAUSED-withheld read mid-flight answered by 403 messaging_not_permitted (a CURRENT seat on the body), re-reads in flight — the not-permitted alert sits over the NEUTRAL note, the child stays explicit, no toast", async () => {
    const sendD = await raceIntoWithheldRead(SUSPENDED_WITHHELD);
    expect(banner()!.textContent).toContain(M.states.pausedTitle);
    expect(withheldNote()!.textContent).toContain(M.states.historyWithheldBodyPaused);
    holdRefusalReReads();
    await act(async () => { sendD.resolve(refusal403("messaging_not_permitted", { access: CURRENT })); });
    await settle();
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Of course!");
    expect(persisted()).toHaveLength(0);
    expect(cutoffLine()).toBeNull();
    const b = banner();
    expect(b!.getAttribute("role")).toBe("alert");
    expect(b!.textContent).toContain(M.states.notPermittedTitle);
    expect(bannerBodyText()).toBe(M.states.notPermittedBodyWithheld);
    expect(text()).not.toContain(M.states.pausedTitle);
    expect(headerSubject()!.textContent).toBe(about("Mia Chen"));
    const note = withheldNote();
    expect(note).not.toBeNull();
    expect(note!.getAttribute("role")).toBe("status");
    expect(note!.textContent).toContain(M.states.historyWithheldBodyUnconfirmed);
    expect(note!.textContent).not.toContain(M.states.historyWithheldBody);
    expect(note!.textContent).not.toContain(M.states.historyWithheldBodyPaused);
    expect(note!.textContent).not.toContain(M.states.historyWithheldBodyPending);
    expect(note!.textContent).not.toMatch(/\bended\b|\bpaused\b|\binvitation\b/i);
    expect(toast).not.toHaveBeenCalled();
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });

  it("the same race whose re-reads FAIL: the neutral note stands under staleBodyClosed in the thread pane; a Refresh that lands current takes it away, shows the transcript, and keeps the composer closed with the bounded copy", async () => {
    const sendD = await raceIntoWithheldRead(SUSPENDED_WITHHELD);
    const holds = holdRefusalReReads();
    await act(async () => { sendD.resolve(refusal403("messaging_not_permitted", { access: CURRENT })); });
    await settle();
    await act(async () => { holds.list.resolve(LIST_FAILED); holds.thread.resolve(LIST_FAILED); });
    await settle();
    expect(composer()!.disabled).toBe(true);
    expect(threadPane().textContent).toContain(M.states.staleBodyClosed);
    expect(bannerBodyText()).toBe(M.states.notPermittedBodyWithheld);
    expect(withheldNote()!.textContent).toContain(M.states.historyWithheldBodyUnconfirmed);
    expect(withheldNote()!.textContent).not.toMatch(/\bended\b/i);
    listConversations.mockResolvedValue({ status: "success", data: [convo(CURRENT)] });
    listThread.mockResolvedValue({ status: "success", data: { messages: HISTORY, access: CURRENT } });
    await act(async () => { byText(M.states.refresh)!.click(); });
    await settle();
    expect(withheldNote()).toBeNull();
    expect(persisted()).toHaveLength(1);
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Of course!");
    expect(bannerBodyText()).toBe(M.states.notPermittedBody);
    expect(document.body.querySelector("[data-row-access]")).toBeNull();
    expect(toast).not.toHaveBeenCalled();
  });
});

/* ------------------------------------------------------------------------- */
/* Fix round 13 — verifier round-12 F1: a transient / not-permitted refusal  */
/* is SUPERSEDED by a later server statement that the seat ENDED             */
/* ------------------------------------------------------------------------- */

const PAUSED_SINCE = "2026-09-21T10:00:00.000Z";
const END_AT = "2026-09-21T11:30:00.000Z";
const PAUSED_STAMPED = access("suspended", "access_suspended", { visibleThrough: PAUSED_SINCE });
const PENDING_STAMPED = access("pending", "access_pending", { visibleThrough: PAUSED_SINCE });
const REVOKED_LATER = access("ended", "access_revoked", { endedAt: END_AT, visibleThrough: END_AT });
/** The list pane: the ancestor of the first row that is not the thread pane. */
const listPaneEl = () => (document.body.querySelector("[data-row-subject]") as HTMLElement).closest(".max-h-\\[420px\\]") as ParentNode;
const buttonIn = (scope: ParentNode, label: string) =>
  ([...scope.querySelectorAll("button")] as HTMLButtonElement[]).find((b) => (b.textContent ?? "").trim() === label) ?? null;

async function refuseThen(code: string, body: ConversationAccess, reReads: { list: unknown; thread: unknown }) {
  listConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(CURRENT)] }));
  listThread.mockImplementation(() => Promise.resolve({ status: "success", data: { messages: HISTORY, access: CURRENT } }));
  await render();
  expect(composer()!.disabled).toBe(false);
  type(composer()!, "Hi there");
  sendMessage.mockResolvedValueOnce(refusal403(code, { access: body }));
  listConversations.mockImplementationOnce(() => Promise.resolve(reReads.list));
  listThread.mockImplementationOnce(() => Promise.resolve(reReads.thread));
  await act(async () => { byText(M.send)!.click(); });
  await settle();
  expect(sendMessage).toHaveBeenCalledTimes(1);
  expect(composer()!.disabled).toBe(true);
  expect(composer()!.value).toBe("Hi there");
}

function expectRevokedEndStands() {
  const b = banner();
  expect(b).not.toBeNull();
  expect(b!.getAttribute("role")).toBe("alert");
  expect(b!.textContent).toContain(M.states.revokedTitle);
  expect(bannerBodyText()).toBe(M.states.revokedBody);
  expect(text()).not.toContain(M.states.pausedTitle);
  expect(text()).not.toContain(M.states.pendingTitle);
  expect(text()).not.toMatch(/until it.s restored|until it is\b/i);
  expect(rowAccess()!.getAttribute("data-row-access")).toBe("revoked");
  expect(cutoffLine()!.textContent).toContain(formatDateTime(END_AT, "en"));
  expect(cutoffLine()!.textContent).not.toContain(formatDateTime(PAUSED_SINCE, "en"));
  expect(headerSubject()!.textContent).toBe(about("Mia Chen"));
  expect(composerSubject()!.textContent).toBe(about("Mia Chen"));
  expect(composer()!.disabled).toBe(true);
  expect(composer()!.value).toBe("Hi there");
  expect(toast).not.toHaveBeenCalled();
}

describe("RoleMessages — a later END supersedes a transient / not-permitted refusal (fix-13 / verifier round-12 F1)", () => {
  it("REGRESSION (verify-12 probe Q-Z1 twin): 403 access_suspended, re-reads FAIL, the list's Refresh lands ended/access_revoked — revoked alert + row badge + the END's cutoff, the child stays explicit, no toast; never 'paused … until it's restored' beside 'Access ended'", async () => {
    await refuseThen("access_suspended", PAUSED_STAMPED, { list: LIST_FAILED, thread: LIST_FAILED });
    expect(banner()!.getAttribute("role")).toBe("status");
    expect(banner()!.textContent).toContain(M.states.pausedTitle);
    expect(document.activeElement).toBe(banner());
    listConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(REVOKED_LATER)] }));
    listThread.mockImplementation(() => Promise.resolve({ status: "success", data: { messages: HISTORY, access: REVOKED_LATER } }));
    await act(async () => { buttonIn(listPaneEl(), M.states.refresh)!.click(); });
    await settle();
    expectRevokedEndStands();
    expect(document.activeElement).toBe(banner());
    // Immutable from here: a later current list read reopens nothing.
    listConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(CURRENT)] }));
    await act(async () => { buttonIn(listPaneEl(), M.states.refresh)?.click(); });
    await settle();
    expect(banner()!.textContent).toContain(M.states.revokedTitle);
    expect(composer()!.disabled).toBe(true);
  });

  it("the refusal's OWN re-reads land the END (Z2 twin), and a PENDING refusal whose re-reads land an ABSENCE (Z3 twin) renders the expired alert over the END note — never the invitation copy", async () => {
    await refuseThen("access_suspended", PAUSED_STAMPED, {
      list: { status: "success", data: [convo(REVOKED_LATER)] },
      thread: { status: "success", data: { messages: HISTORY, access: REVOKED_LATER } },
    });
    expectRevokedEndStands();
    act(() => root!.unmount());
    root = null;
    container?.remove();
    container = null;
    vi.clearAllMocks();
    sendMessage.mockReset();
    listConversations.mockReset();
    listThread.mockReset();
    listStudentsForTeacher.mockResolvedValue({ status: "success", data: ROSTER });
    await refuseThen("access_pending", PENDING_STAMPED, {
      list: { status: "success", data: [convo(ABSENT)] },
      thread: { status: "success", data: { messages: [], access: ABSENT } },
    });
    expect(banner()!.getAttribute("role")).toBe("alert");
    expect(banner()!.textContent).toContain(M.states.expiredTitle);
    expect(bannerBodyText()).toBe(M.states.expiredBodyWithheld);
    expect(text()).not.toContain(M.states.pendingTitle);
    expect(text()).not.toContain(M.states.revokedTitle);
    const note = withheldNote();
    expect(note).not.toBeNull();
    expect(note!.textContent).toContain(M.states.historyWithheldBody);
    expect(note!.textContent).not.toContain(M.states.historyWithheldBodyPending);
    expect(note!.textContent).not.toMatch(/invitation/i);
    expect(rowAccess()!.getAttribute("data-row-access")).toBe("expired");
    expect(persisted()).toHaveLength(0);
    expect(cutoffLine()).toBeNull();
    expect(headerSubject()!.textContent).toBe(about("Mia Chen"));
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Hi there");
    expect(toast).not.toHaveBeenCalled();
  });
});

// ── fix-14 (verifier round-13 F1, F2) ────────────────────────────────────────
const PAUSED_LATER = access("suspended", "access_suspended", { visibleThrough: END_AT });
const PENDING_LATER = access("pending", "access_pending", { visibleThrough: END_AT });
const searchBox = () => document.body.querySelector(`input[aria-label="${M.search}"]`) as HTMLInputElement;

/** Type + Send refused with `code` and the 403 body's own `access`; the refusal's re-reads are DEFERRED (the 403 lands first). */
async function refuseDeferred(code: string, body: ConversationAccess) {
  listConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(CURRENT)] }));
  listThread.mockImplementation(() => Promise.resolve({ status: "success", data: { messages: HISTORY, access: CURRENT } }));
  await render();
  type(composer()!, "Hi there");
  sendMessage.mockResolvedValueOnce(refusal403(code, { access: body }));
  let resolveList!: (v: unknown) => void;
  let resolveThread!: (v: unknown) => void;
  const list = new Promise<unknown>((res) => { resolveList = res; });
  const thread = new Promise<unknown>((res) => { resolveThread = res; });
  listConversations.mockImplementationOnce(() => list);
  listThread.mockImplementationOnce(() => thread);
  await act(async () => { byText(M.send)!.click(); });
  await settle();
  expect(sendMessage).toHaveBeenCalledTimes(1);
  expect(composer()!.disabled).toBe(true);
  expect(document.activeElement).toBe(banner());
  return { resolveList, resolveThread };
}

function expectPausedStands(rowToo = true) {
  const b = banner();
  expect(b).not.toBeNull();
  expect(b!.getAttribute("role")).toBe("status");
  expect(b!.textContent).toContain(M.states.pausedTitle);
  expect(bannerBodyText()).toBe(M.states.pausedBody);
  expect(text()).not.toContain(M.states.pendingTitle);
  expect(text()).not.toContain(M.states.pendingBody);
  expect(text()).not.toContain(M.states.revokedTitle);
  if (rowToo) expect(rowAccess()!.getAttribute("data-row-access")).toBe("paused");
  expect(cutoffLine()!.textContent).toContain(formatDateTime(END_AT, "en"));
  expect(cutoffLine()!.textContent).not.toContain(formatDateTime(PAUSED_SINCE, "en"));
  expect(headerSubject()!.textContent).toBe(about("Mia Chen"));
  expect(composerSubject()!.textContent).toBe(about("Mia Chen"));
  expect(composer()!.disabled).toBe(true);
  expect(composer()!.value).toBe("Hi there");
  expect(composer()!.getAttribute("aria-describedby")).toBe(b!.id);
  expect(toast).not.toHaveBeenCalled();
  expect(sendMessage).toHaveBeenCalledTimes(1);
}

async function refreshLandsCurrent() {
  listConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(CURRENT)] }));
  listThread.mockImplementation(() => Promise.resolve({ status: "success", data: { messages: HISTORY, access: CURRENT } }));
  await act(async () => { buttonIn(listPaneEl(), M.states.refresh)!.click(); });
  await settle();
  expect(banner()).toBeNull();
  expect(composer()!.disabled).toBe(false);
  expect(composer()!.value).toBe("Hi there");
  expect(sendMessage).toHaveBeenCalledTimes(1);
}

describe("RoleMessages — a replaced refusal steals no keyboard (fix-14 / verifier round-13 F1)", () => {
  it("REGRESSION (verify-13 probe Q-AA1 twin): 403 access_suspended, the teacher Tabs to the search box while the re-reads are in flight, the re-reads land ended/access_revoked — revoked alert, child explicit, no toast, and the keyboard stays in the search box", async () => {
    const reReads = await refuseDeferred("access_suspended", PAUSED_STAMPED);
    act(() => { searchBox().focus(); });
    expect(document.activeElement).toBe(searchBox());
    await act(async () => {
      reReads.resolveList({ status: "success", data: [convo(REVOKED_LATER)] });
      reReads.resolveThread({ status: "success", data: { messages: HISTORY, access: REVOKED_LATER } });
    });
    await settle();
    expectRevokedEndStands();
    expect(document.activeElement).toBe(searchBox());
  });

  it("the same for a TRANSIENT replacement (thread read lands suspended, list re-read failed): paused status, keyboard left in the search box, and the later current lift leaves it there; the control with the keyboard on the banner keeps it there and hands it to the reopened composer on the lift", async () => {
    let reReads = await refuseDeferred("access_pending", PENDING_STAMPED);
    act(() => { searchBox().focus(); });
    await act(async () => {
      reReads.resolveList(LIST_FAILED);
      reReads.resolveThread({ status: "success", data: { messages: HISTORY, access: PAUSED_LATER } });
    });
    await settle();
    expectPausedStands(false);
    expect(document.activeElement).toBe(searchBox());
    await refreshLandsCurrent();
    expect(document.activeElement).toBe(searchBox());
    act(() => root!.unmount());
    root = null;
    container?.remove();
    container = null;
    vi.clearAllMocks();
    sendMessage.mockReset();
    listConversations.mockReset();
    listThread.mockReset();
    listStudentsForTeacher.mockResolvedValue({ status: "success", data: ROSTER });
    reReads = await refuseDeferred("access_pending", PENDING_STAMPED);
    const before = banner();
    await act(async () => {
      reReads.resolveList(LIST_FAILED);
      reReads.resolveThread({ status: "success", data: { messages: HISTORY, access: PAUSED_LATER } });
    });
    await settle();
    expectPausedStands(false);
    expect(banner()).toBe(before);
    expect(document.activeElement).toBe(banner());
    await refreshLandsCurrent();
    expect(document.activeElement).toBe(composer());
  });
});

describe("RoleMessages — the newest TRANSIENT statement replaces a held transient refusal (fix-14 / verifier round-13 F2)", () => {
  it("REGRESSION (verify-13 probe Q-AA3 twin): 403 access_pending, re-reads FAIL, Refresh lands row + read suspended — paused status with pausedBody, row 'Paused', the pause's own cutoff, child explicit, no toast, the keyboard still on the banner", async () => {
    await refuseThen("access_pending", PENDING_STAMPED, { list: LIST_FAILED, thread: LIST_FAILED });
    expect(banner()!.textContent).toContain(M.states.pendingTitle);
    expect(document.activeElement).toBe(banner());
    listConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(PAUSED_LATER)] }));
    listThread.mockImplementation(() => Promise.resolve({ status: "success", data: { messages: HISTORY, access: PAUSED_LATER } }));
    await act(async () => { buttonIn(listPaneEl(), M.states.refresh)!.click(); });
    await settle();
    expectPausedStands();
    expect(document.activeElement).toBe(banner());
  });

  it("the other direction (a PAUSED refusal whose own re-reads land pending) renders the pending status with the invitation copy and the pending statement's stamp; an END beside a pending row still wins; and a held messaging_not_permitted is NOT replaced by a later paused row (declared)", async () => {
    await refuseThen("access_suspended", PAUSED_STAMPED, {
      list: { status: "success", data: [convo(PENDING_LATER)] },
      thread: { status: "success", data: { messages: HISTORY, access: PENDING_LATER } },
    });
    expect(banner()!.getAttribute("role")).toBe("status");
    expect(banner()!.textContent).toContain(M.states.pendingTitle);
    expect(bannerBodyText()).toBe(M.states.pendingBody);
    expect(text()).not.toContain(M.states.pausedTitle);
    expect(rowAccess()!.getAttribute("data-row-access")).toBe("pending");
    expect(cutoffLine()!.textContent).toContain(formatDateTime(END_AT, "en"));
    expect(cutoffLine()!.textContent).not.toContain(formatDateTime(PAUSED_SINCE, "en"));
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Hi there");
    expect(document.activeElement).toBe(banner());
    const reset = async () => {
      act(() => root!.unmount());
      root = null;
      container?.remove();
      container = null;
      vi.clearAllMocks();
      sendMessage.mockReset();
      listConversations.mockReset();
      listThread.mockReset();
      listStudentsForTeacher.mockResolvedValue({ status: "success", data: ROSTER });
    };
    await reset();
    await refuseThen("access_suspended", PAUSED_STAMPED, {
      list: { status: "success", data: [convo(PENDING_LATER)] },
      thread: { status: "success", data: { messages: HISTORY, access: REVOKED_LATER } },
    });
    expect(banner()!.getAttribute("role")).toBe("alert");
    expect(banner()!.textContent).toContain(M.states.revokedTitle);
    expect(text()).not.toContain(M.states.pendingTitle);
    await reset();
    await refuseThen("messaging_not_permitted", CURRENT, { list: LIST_FAILED, thread: LIST_FAILED });
    expect(banner()!.textContent).toContain(M.states.notPermittedTitle);
    listConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(PAUSED_LATER)] }));
    listThread.mockImplementation(() => Promise.resolve({ status: "success", data: { messages: HISTORY, access: PAUSED_LATER } }));
    await act(async () => { buttonIn(listPaneEl(), M.states.refresh)!.click(); });
    await settle();
    expect(banner()!.textContent).toContain(M.states.notPermittedTitle);
    expect(rowAccess()!.getAttribute("data-row-access")).toBe("paused");
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Hi there");
    expect(toast).not.toHaveBeenCalled();
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });
});

// ── fix-15 (verifier round-14 F1, F2) ────────────────────────────────────────
const listRowEl = () => (document.body.querySelector("[data-row-subject]") as HTMLElement | null)?.closest("button") as HTMLButtonElement | null;
const listSpinnerEl = () => {
  const pane = listPaneEl() as HTMLElement | null;
  return pane ? pane.querySelector(".animate-spin") : (document.body.querySelector(".max-h-\\[420px\\] .animate-spin"));
};

describe("RoleMessages — a later ROW of the other transient kind beside a later read that says current follows the row (fix-15 / verifier round-14 F1)", () => {
  it("REGRESSION (verify-14 AB4 twin on the role inbox): 403 access_suspended, the re-reads land the row PENDING beside a CURRENT read — pending status with pendingBody beside the row badge 'pending', the pending statement's stamp, child explicit, no toast, one thread re-read, nothing loops", async () => {
    await refuseThen("access_suspended", PAUSED_STAMPED, {
      list: { status: "success", data: [convo(PENDING_LATER)] },
      thread: { status: "success", data: { messages: HISTORY, access: CURRENT } },
    });
    await settle();
    const b = banner();
    expect(b!.getAttribute("role")).toBe("status");
    expect(b!.textContent).toContain(M.states.pendingTitle);
    expect(bannerBodyText()).toBe(M.states.pendingBody);
    expect(text()).not.toContain(M.states.pausedTitle);
    expect(text()).not.toContain(M.states.pausedBody);
    expect(rowAccess()!.getAttribute("data-row-access")).toBe("pending");
    expect(cutoffLine()!.textContent).toContain(formatDateTime(END_AT, "en"));
    expect(cutoffLine()!.textContent).not.toContain(formatDateTime(PAUSED_SINCE, "en"));
    expect(headerSubject()!.textContent).toBe(about("Mia Chen"));
    expect(composerSubject()!.textContent).toBe(about("Mia Chen"));
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Hi there");
    expect(composer()!.getAttribute("aria-describedby")).toBe(b!.id);
    expect(document.activeElement).toBe(b);
    const threadReads = listThread.mock.calls.length;
    await settle();
    await settle();
    expect(listThread.mock.calls.length).toBe(threadReads);
    expect(banner()!.textContent).toContain(M.states.pendingTitle);
    expect(toast).not.toHaveBeenCalled();
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });

  it("the mirror (pending refusal, row PAUSED beside a CURRENT read) follows the row with the keyboard left in the search box; the SAME kind beside a current read replaces nothing", async () => {
    const reReads = await refuseDeferred("access_pending", PENDING_STAMPED);
    act(() => { searchBox().focus(); });
    await act(async () => {
      reReads.resolveList({ status: "success", data: [convo(PAUSED_LATER)] });
      reReads.resolveThread({ status: "success", data: { messages: HISTORY, access: CURRENT } });
    });
    await settle();
    await settle();
    expectPausedStands();
    expect(document.activeElement).toBe(searchBox());
    act(() => root!.unmount());
    root = null;
    container?.remove();
    container = null;
    vi.clearAllMocks();
    sendMessage.mockReset();
    listConversations.mockReset();
    listThread.mockReset();
    listStudentsForTeacher.mockResolvedValue({ status: "success", data: ROSTER });
    await refuseThen("access_suspended", PAUSED_STAMPED, {
      list: { status: "success", data: [convo(PAUSED_LATER)] },
      thread: { status: "success", data: { messages: HISTORY, access: CURRENT } },
    });
    await settle();
    await settle();
    expect(banner()!.textContent).toContain(M.states.pausedTitle);
    expect(rowAccess()!.getAttribute("data-row-access")).toBe("paused");
    expect(cutoffLine()!.textContent).toContain(formatDateTime(PAUSED_SINCE, "en"));
    expect(cutoffLine()!.textContent).not.toContain(formatDateTime(END_AT, "en"));
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Hi there");
    expect(toast).not.toHaveBeenCalled();
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });
});

describe("RoleMessages — the list pane renders from what is HELD, so a Refresh over a FAILED list read blanks nothing (fix-15 / verifier round-14 F2)", () => {
  it("REGRESSION (verify-14 probe Q-AB4 twin): pending refusal, re-reads FAIL, the teacher Tabs to a list row, Refresh with the list read in flight — the SAME row stays mounted and focused, nothing spins, the stale banner stays until the server answers; the reload landing paused replaces the refusal without stealing the keyboard", async () => {
    await refuseThen("access_pending", PENDING_STAMPED, { list: LIST_FAILED, thread: LIST_FAILED });
    expect(banner()!.textContent).toContain(M.states.pendingTitle);
    expect(buttonIn(listPaneEl(), M.states.refresh)).not.toBeNull();
    const row = listRowEl();
    expect(row).not.toBeNull();
    act(() => { row!.focus(); });
    expect(document.activeElement).toBe(row);
    const list = holdOnce<unknown>();
    listConversations.mockImplementationOnce(() => list.promise);
    await act(async () => { buttonIn(listPaneEl(), M.states.refresh)!.click(); });
    await settle();
    expect(listRowEl()).toBe(row);
    expect(document.activeElement).toBe(row);
    expect(listSpinnerEl()).toBeNull();
    expect((listPaneEl() as HTMLElement).textContent).toContain(M.states.staleTitle);
    expect(buttonIn(listPaneEl(), M.states.refresh)).not.toBeNull();
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Hi there");
    await act(async () => { list.resolve({ status: "success", data: [convo(PAUSED_LATER)] }); });
    await settle();
    await settle();
    expect(banner()!.textContent).toContain(M.states.pausedTitle);
    expect(rowAccess()!.getAttribute("data-row-access")).toBe("paused");
    expect((listPaneEl() as HTMLElement).textContent).not.toContain(M.states.staleTitle);
    expect(listRowEl()).toBe(row);
    expect(document.activeElement).toBe(row);
    expect(headerSubject()!.textContent).toBe(about("Mia Chen"));
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Hi there");
    expect(toast).not.toHaveBeenCalled();
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });

  it("the Refresh button keeps the keyboard through the reload it launched (mounted in flight; the same element when the read fails again); a reload that succeeds takes the banner away and the row landing current lifts the refusal with the draft", async () => {
    await refuseThen("access_pending", PENDING_STAMPED, { list: LIST_FAILED, thread: LIST_FAILED });
    const refresh = buttonIn(listPaneEl(), M.states.refresh)!;
    act(() => { refresh.focus(); });
    const first = holdOnce<unknown>();
    listConversations.mockImplementationOnce(() => first.promise);
    await act(async () => { refresh.click(); });
    await settle();
    expect(buttonIn(listPaneEl(), M.states.refresh)).toBe(refresh);
    expect(document.activeElement).toBe(refresh);
    expect(listRowEl()).not.toBeNull();
    expect(listSpinnerEl()).toBeNull();
    await act(async () => { first.resolve(LIST_FAILED); });
    await settle();
    expect(buttonIn(listPaneEl(), M.states.refresh)).toBe(refresh);
    expect(document.activeElement).toBe(refresh);
    expect(banner()!.textContent).toContain(M.states.pendingTitle);
    listConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(CURRENT)] }));
    listThread.mockImplementation(() => Promise.resolve({ status: "success", data: { messages: HISTORY, access: CURRENT } }));
    await act(async () => { refresh.click(); });
    await settle();
    expect((listPaneEl() as HTMLElement).textContent).not.toContain(M.states.staleTitle);
    expect(buttonIn(listPaneEl(), M.states.refresh)).toBeNull();
    expect(banner()).toBeNull();
    expect(composer()!.disabled).toBe(false);
    expect(composer()!.value).toBe("Hi there");
    expect(toast).not.toHaveBeenCalled();
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });
});

// ── fix-16 (verifier round-15 F1, F2) ────────────────────────────────────────
describe("RoleMessages — a coeval CURRENT row beside a read of the other transient kind is the lift's, and the read path then decides (fix-16 / verifier round-15 F1)", () => {
  it("REGRESSION (verify-15 Q-AC1 twin on the role inbox): 403 access_suspended, the re-reads land in ONE render the row CURRENT beside a PENDING read — lifted; the composer closes from the newer read (pending status, no badge, the read's stamp, child explicit, no toast) with exactly ONE thread re-read; that re-read landing current reopens the composer with the draft and the keyboard", async () => {
    const reReads = await refuseDeferred("access_suspended", PAUSED_STAMPED);
    expect(banner()!.textContent).toContain(M.states.pausedTitle);
    const threadReadsBefore = listThread.mock.calls.length;
    const reconcile = holdOnce<unknown>();
    listThread.mockImplementationOnce(() => reconcile.promise);
    await act(async () => {
      reReads.resolveList({ status: "success", data: [convo(CURRENT)] });
      reReads.resolveThread({ status: "success", data: { messages: HISTORY, access: PENDING_LATER } });
    });
    await settle();
    await settle();
    expect(listThread.mock.calls.length).toBe(threadReadsBefore + 1);
    const b = banner();
    expect(b).not.toBeNull();
    expect(b!.getAttribute("role")).toBe("status");
    expect(b!.textContent).toContain(M.states.pendingTitle);
    expect(bannerBodyText()).toBe(M.states.pendingBody);
    expect(text()).not.toContain(M.states.pausedTitle);
    expect(text()).not.toContain(M.states.pausedBody);
    expect(rowAccess()).toBeNull();
    expect(cutoffLine()!.textContent).toContain(formatDateTime(END_AT, "en"));
    expect(cutoffLine()!.textContent).not.toContain(formatDateTime(PAUSED_SINCE, "en"));
    expect(headerSubject()!.textContent).toBe(about("Mia Chen"));
    expect(composerSubject()!.textContent).toBe(about("Mia Chen"));
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Hi there");
    expect(composer()!.getAttribute("aria-describedby")).toBe(b!.id);
    expect(document.activeElement).toBe(b);
    await act(async () => { reconcile.resolve({ status: "success", data: { messages: HISTORY, access: CURRENT } }); });
    await settle();
    await settle();
    expect(banner()).toBeNull();
    expect(cutoffLine()).toBeNull();
    expect(rowAccess()).toBeNull();
    expect(composer()!.disabled).toBe(false);
    expect(composer()!.value).toBe("Hi there");
    expect(document.activeElement).toBe(composer());
    expect(headerSubject()!.textContent).toBe(about("Mia Chen"));
    expect(listThread.mock.calls.length).toBe(threadReadsBefore + 1);
    expect(toast).not.toHaveBeenCalled();
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });

  it("the mirror (pending refusal, row CURRENT beside a PAUSED read in one render) is lifted and closed from the read until its one re-read lands current; the keyboard moved to the search box meanwhile stays there", async () => {
    const reReads = await refuseDeferred("access_pending", PENDING_STAMPED);
    act(() => { searchBox().focus(); });
    const threadReadsBefore = listThread.mock.calls.length;
    const reconcile = holdOnce<unknown>();
    listThread.mockImplementationOnce(() => reconcile.promise);
    await act(async () => {
      reReads.resolveList({ status: "success", data: [convo(CURRENT)] });
      reReads.resolveThread({ status: "success", data: { messages: HISTORY, access: PAUSED_LATER } });
    });
    await settle();
    await settle();
    expect(listThread.mock.calls.length).toBe(threadReadsBefore + 1);
    expectPausedStands(false);
    expect(rowAccess()).toBeNull();
    expect(document.activeElement).toBe(searchBox());
    await act(async () => { reconcile.resolve({ status: "success", data: { messages: HISTORY, access: CURRENT } }); });
    await settle();
    await settle();
    expect(banner()).toBeNull();
    expect(composer()!.disabled).toBe(false);
    expect(composer()!.value).toBe("Hi there");
    expect(document.activeElement).toBe(searchBox());
    expect(listThread.mock.calls.length).toBe(threadReadsBefore + 1);
    expect(toast).not.toHaveBeenCalled();
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });
});

describe("RoleMessages — the stale banner's Refresh landing a SUCCESSFUL list hands a dropped keyboard to the list container, after the thread pane's own handoffs (fix-16 / verifier round-15 F2)", () => {
  it("REGRESSION (verify-15 AC3 twin on the role inbox): no refusal held (a 409's list re-read FAILED, the box then cleared); Tab to Refresh, press it, the reload succeeds — the banner and its button leave and the keyboard lands on the list container (named, tabIndex -1), not on <body>; with the keyboard in the search box instead, it stays there", async () => {
    // The role inbox re-reads the list only on a refusal: a 409 whose re-read fails shows the stale banner; clearing the
    // box ends the mismatch, so no refusal is held when Refresh is pressed.
    await render();
    sendMessage.mockResolvedValueOnce(MISMATCH);
    listConversations.mockImplementationOnce(() => Promise.resolve(LIST_FAILED));
    await compose("Of course!");
    await settle();
    expect(text()).toContain(M.states.mismatchTitle);
    type(composer()!, "");
    expect(text()).not.toContain(M.states.mismatchTitle);
    const pane = listPaneEl() as HTMLElement;
    const refresh = buttonIn(pane, M.states.refresh);
    expect(refresh).not.toBeNull();
    act(() => { refresh!.focus(); });
    expect(document.activeElement).toBe(refresh);
    await act(async () => { refresh!.click(); });
    await settle();
    await settle();
    expect(buttonIn(pane, M.states.refresh)).toBeNull();
    expect(pane.textContent).not.toContain(M.states.staleTitle);
    expect(document.activeElement).toBe(pane);
    expect(pane.getAttribute("aria-label")).toBe(M.scope.listLabel);
    expect(pane.getAttribute("tabindex")).toBe("-1");
    expect(composer()!.disabled).toBe(false);
    expect(listRowEl()).not.toBeNull();
    // Again with the keyboard in the search box: a Refresh pressed with the mouse steals nothing.
    sendMessage.mockResolvedValueOnce(MISMATCH);
    listConversations.mockImplementationOnce(() => Promise.resolve(LIST_FAILED));
    await compose("And thanks.");
    await settle();
    type(composer()!, "");
    const again = buttonIn(pane, M.states.refresh);
    expect(again).not.toBeNull();
    act(() => { searchBox().focus(); });
    await act(async () => { again!.click(); });
    await settle();
    await settle();
    expect(buttonIn(pane, M.states.refresh)).toBeNull();
    expect(document.activeElement).toBe(searchBox());
    expect(toast).not.toHaveBeenCalled();
  });

  it("the thread pane's handoffs come first: with a refusal held and the keyboard on Refresh, a reload landing the row CURRENT lifts it and the keyboard goes to the reopened composer; one landing the OTHER kind parks it on the access banner; the SAME kind again gives it to the list container", async () => {
    await refuseThen("access_pending", PENDING_STAMPED, { list: LIST_FAILED, thread: LIST_FAILED });
    let refresh = buttonIn(listPaneEl(), M.states.refresh)!;
    act(() => { refresh.focus(); });
    listConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(CURRENT)] }));
    listThread.mockImplementation(() => Promise.resolve({ status: "success", data: { messages: HISTORY, access: CURRENT } }));
    await act(async () => { refresh.click(); });
    await settle();
    await settle();
    expect(buttonIn(listPaneEl(), M.states.refresh)).toBeNull();
    expect(banner()).toBeNull();
    expect(composer()!.disabled).toBe(false);
    expect(composer()!.value).toBe("Hi there");
    expect(document.activeElement).toBe(composer());
    for (const [row, expectation] of [
      [PAUSED_LATER, "banner"],
      [PENDING_LATER, "list"],
    ] as const) {
      act(() => root!.unmount());
      root = null;
      container?.remove();
      container = null;
      vi.clearAllMocks();
      sendMessage.mockReset();
      listConversations.mockReset();
      listThread.mockReset();
      listStudentsForTeacher.mockResolvedValue({ status: "success", data: ROSTER });
      await refuseThen("access_pending", PENDING_STAMPED, { list: LIST_FAILED, thread: LIST_FAILED });
      refresh = buttonIn(listPaneEl(), M.states.refresh)!;
      act(() => { refresh.focus(); });
      listConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(row)] }));
      await act(async () => { refresh.click(); });
      await settle();
      await settle();
      expect(buttonIn(listPaneEl(), M.states.refresh)).toBeNull();
      expect(composer()!.disabled).toBe(true);
      expect(composer()!.value).toBe("Hi there");
      if (expectation === "banner") {
        expect(banner()!.textContent).toContain(M.states.pausedTitle);
        expect(rowAccess()!.getAttribute("data-row-access")).toBe("paused");
        expect(document.activeElement).toBe(banner());
      } else {
        expect(banner()!.textContent).toContain(M.states.pendingTitle);
        expect(cutoffLine()!.textContent).toContain(formatDateTime(PAUSED_SINCE, "en"));
        expect(document.activeElement).toBe(listPaneEl());
      }
      expect(toast).not.toHaveBeenCalled();
      expect(sendMessage).toHaveBeenCalledTimes(1);
    }
  });
});
