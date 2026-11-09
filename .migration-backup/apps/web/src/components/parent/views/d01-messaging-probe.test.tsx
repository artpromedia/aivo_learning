// @vitest-environment jsdom
/**
 * D01 §2 verification probes — messaging access & draft safety (contract C02).
 *
 * Unlike `MessagesView.test.tsx`, these probes do NOT mock `@/lib/api`: only
 * `fetch` is stubbed, so every state is driven through the REAL transport
 * (`wire/transport.ts` → `wire/comms.ts` adapters → `threadAccess` decoder →
 * `MessagesView`). That proves the component reads the exact server fields
 * the handoff names (`access.state/reason/visibleThrough/historyWithheld` on
 * the list row; `403 { error }` / `409 { error: "learner_mismatch" }` on a
 * send) — not fixtures shaped by hand.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../../messages/en.json";
import type { Learner } from "@/lib/contracts/types";
import { formatDateTime } from "@/lib/time";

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
    useLocale: () => "en",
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

const MIA = { id: "learner-mia", firstName: "Mia", lastName: "Chen" } as Learner;
const THEO = { id: "learner-theo", firstName: "Theo", lastName: "Chen" } as Learner;

let learnerCtx: { status: string; learners: Learner[]; activeLearner?: Learner } = {
  status: "success",
  learners: [MIA, THEO],
  activeLearner: MIA,
};
vi.mock("../ParentLearnerContext", () => ({
  useParentLearners: () => learnerCtx,
}));

import { MessagesView } from "./MessagesView";

/* ------------------------------------------------------------------ */
/* The C02 wire, exactly as comms-svc answers through the BFF           */
/* ------------------------------------------------------------------ */

const CUTOFF = "2026-09-20T09:30:00.000Z";

type AccessWire = {
  state: "current" | "suspended" | "pending" | "ended";
  reason: string | null;
  endedAt: string | null;
  visibleThrough: string | null;
  historyWithheld: boolean;
};
const CURRENT: AccessWire = { state: "current", reason: null, endedAt: null, visibleThrough: null, historyWithheld: false };
const REVOKED: AccessWire = { state: "ended", reason: "access_revoked", endedAt: CUTOFF, visibleThrough: CUTOFF, historyWithheld: false };
const EXPIRED: AccessWire = { state: "ended", reason: "access_expired", endedAt: CUTOFF, visibleThrough: CUTOFF, historyWithheld: false };

const participants = [
  { id: "u-parent", displayName: "Pat Chen", role: "PARENT", self: true, accessState: "current", accessEndedAt: null, accessEndedReason: null },
  { id: "u-rivera", displayName: "Ms. Rivera", role: "TEACHER", self: false, accessState: "current", accessEndedAt: null, accessEndedReason: null },
];

const threadRow = (id: string, subject: string, learnerId: string | null, access: AccessWire) => ({
  id,
  subject,
  learnerId,
  lastMessageAt: "2026-09-21T14:05:00.000Z",
  unread: 0,
  participants,
  lastMessage: { body: "See you Thursday" },
  access,
});

const HISTORY = {
  threadId: "t-mia",
  messages: [
    { id: "m-1", senderUserId: "u-rivera", body: "Mia read aloud for ten minutes today.", createdAt: "2026-09-21T13:00:00.000Z", mine: false },
  ],
};

type Route = { status: number; body: unknown };
/** What each request gets; keyed by `${METHOD} ${path-without-base}`. */
let routes: Record<string, Route | ((init: RequestInit | undefined) => Route)> = {};
const requests: { method: string; path: string; body: unknown }[] = [];

function jsonResponse(r: Route): Response {
  return new Response(JSON.stringify(r.body), {
    status: r.status,
    headers: { "content-type": "application/json" },
  });
}

beforeEach(() => {
  requests.length = 0;
  routes = {};
  Element.prototype.scrollIntoView = vi.fn();
  learnerCtx = { status: "success", learners: [MIA, THEO], activeLearner: MIA };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      const method = (init?.method ?? "GET").toUpperCase();
      const path = url.replace(/^https?:\/\/[^/]+/, "");
      requests.push({ method, path, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      const key = `${method} ${path}`;
      const hit = routes[key] ?? routes[`${method} ${path.split("?")[0]}`];
      if (!hit) return new Response("not found", { status: 404 });
      return jsonResponse(typeof hit === "function" ? hit(init) : hit);
    }),
  );
});

let container: HTMLDivElement | null = null;
let root: Root | null = null;

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
  vi.unstubAllGlobals();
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

async function settle() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
    for (let i = 0; i < 16; i += 1) await Promise.resolve();
  });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
    for (let i = 0; i < 16; i += 1) await Promise.resolve();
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

const LIST = "GET /api/bff/comms/api/comms/threads";
const LIST_MIA = `GET /api/bff/comms/api/comms/threads?learnerId=${MIA.id}`;
const LIST_THEO = `GET /api/bff/comms/api/comms/threads?learnerId=${THEO.id}`;
const MSGS = "GET /api/bff/comms/api/comms/threads/t-mia/messages";
const SEND = "POST /api/bff/comms/api/comms/threads/t-mia/messages";

describe("D01 messaging probe — states from the REAL transport (fetch stubbed, nothing else)", () => {
  it("row access_revoked from the wire: composer closed + aria-describedby, alert banner, cutoff from visibleThrough, child + recipient explicit", async () => {
    routes[LIST_MIA] = { status: 200, body: { threads: [threadRow("t-mia", "Ms. Rivera", MIA.id, REVOKED)] } };
    routes[MSGS] = { status: 200, body: { ...HISTORY, access: REVOKED } };
    await render();

    expect(composer()!.disabled).toBe(true);
    expect(byText(M.send)!.disabled).toBe(true);
    const b = banner();
    expect(b).toBeTruthy();
    expect(b!.getAttribute("role")).toBe("alert");
    expect(b!.textContent).toContain(M.states.revokedTitle);
    expect(b!.textContent).toContain(M.states.revokedBody);
    expect(text()).not.toContain(M.states.expiredTitle);
    expect(composer()!.placeholder).toBe(M.states.composerOff);
    // History frozen at the server's own instant.
    expect(persisted()).toHaveLength(1);
    expect(text()).toContain(M.states.historyThrough.replace("{when}", formatDateTime(CUTOFF)));
    // Child and recipient stay explicit.
    expect(text()).toContain(M.about.replace("{child}", "Mia"));
    expect(text()).toContain(M.participants.entry.replace("{name}", "Ms. Rivera").replace("{role}", M.participants.roles.teacher));
    // Nothing was posted.
    expect(requests.filter((r) => r.method === "POST")).toHaveLength(0);
  });

  it("row access_expired from the wire renders the expired copy, never revoked", async () => {
    routes[LIST_MIA] = { status: 200, body: { threads: [threadRow("t-mia", "Ms. Rivera", MIA.id, EXPIRED)] } };
    routes[MSGS] = { status: 200, body: { ...HISTORY, access: EXPIRED } };
    await render();
    expect(banner()!.textContent).toContain(M.states.expiredTitle);
    expect(text()).not.toContain(M.states.revokedTitle);
    expect(composer()!.disabled).toBe(true);
  });

  it("a real 403 { error: access_expired, access } on send closes the composer with the EXPIRED copy and moves focus to the banner", async () => {
    routes[LIST_MIA] = { status: 200, body: { threads: [threadRow("t-mia", "Ms. Rivera", MIA.id, CURRENT)] } };
    routes[MSGS] = { status: 200, body: { ...HISTORY, access: CURRENT } };
    routes[SEND] = { status: 403, body: { error: "access_expired", access: EXPIRED } };
    await render();
    expect(composer()!.disabled).toBe(false);

    await compose("Thank you!");

    expect(requests.find((r) => r.method === "POST")!.body).toEqual({ body: "Thank you!", forLearnerId: MIA.id });
    expect(banner()!.textContent).toContain(M.states.expiredTitle);
    expect(text()).not.toContain(M.states.revokedTitle);
    expect(composer()!.disabled).toBe(true);
    expect(composer()!.value).toBe("Thank you!");
    expect(document.activeElement).toBe(banner());
    expect(persisted()).toHaveLength(1);
  });

  it("a real 403 { error: access_revoked } on send renders the REVOKED copy (distinct from expired)", async () => {
    routes[LIST_MIA] = { status: 200, body: { threads: [threadRow("t-mia", "Ms. Rivera", MIA.id, CURRENT)] } };
    routes[MSGS] = { status: 200, body: { ...HISTORY, access: CURRENT } };
    routes[SEND] = { status: 403, body: { error: "access_revoked", access: REVOKED } };
    await render();
    await compose("Thank you!");
    expect(banner()!.textContent).toContain(M.states.revokedTitle);
    expect(text()).not.toContain(M.states.expiredTitle);
    expect(composer()!.disabled).toBe(true);
  });

  it("a real 409 { error: learner_mismatch } keeps the draft in a live composer and names the child captured at send time", async () => {
    routes[LIST_MIA] = { status: 200, body: { threads: [threadRow("t-mia", "Ms. Rivera", MIA.id, CURRENT)] } };
    routes[MSGS] = { status: 200, body: { ...HISTORY, access: CURRENT } };
    routes[SEND] = { status: 409, body: { error: "learner_mismatch", threadLearnerId: THEO.id } };
    await render();
    await compose("Could we review Mia's reading goal this week?");

    const alert = [...document.body.querySelectorAll('[role="alert"]')].find((el) =>
      (el.textContent ?? "").includes(M.states.mismatchTitle),
    );
    expect(alert).toBeTruthy();
    expect(alert!.textContent).toContain(M.states.mismatchBody.replace("{child}", "Mia"));
    expect(composer()!.disabled).toBe(false);
    expect(composer()!.value).toBe("Could we review Mia's reading goal this week?");
    expect(persisted()).toHaveLength(1);
  });
});

describe("D01 messaging probe — draft must never be redirected to another child (verifier §5.1, now green)", () => {
  it("after a 409, if the re-read list says the thread is now about Theo, a second Send must not carry Theo as the intent for words composed for Mia", async () => {
    let householdReads = 0;
    routes[LIST_MIA] = { status: 200, body: { threads: [threadRow("t-mia", "Ms. Rivera", MIA.id, CURRENT)] } };
    routes[LIST_THEO] = { status: 200, body: { threads: [] } };
    routes[LIST] = () => {
      householdReads += 1;
      return { status: 200, body: { threads: [threadRow("t-mia", "Ms. Rivera", householdReads === 1 ? MIA.id : THEO.id, CURRENT)] } };
    };
    routes[MSGS] = { status: 200, body: { ...HISTORY, access: CURRENT } };
    let sends = 0;
    routes[SEND] = (init) => {
      sends += 1;
      const posted = JSON.parse(String(init?.body)) as { forLearnerId?: string };
      // The real service: a wrong intent is refused; Theo's intent would be accepted.
      return posted.forLearnerId === THEO.id
        ? { status: 201, body: { message: { id: "m-9", senderUserId: "u-parent", body: "x", createdAt: "2026-09-21T15:00:00.000Z" } } }
        : { status: 409, body: { error: "learner_mismatch", threadLearnerId: THEO.id } };
    };
    await render();
    act(() => byText(M.scope.household)!.click());
    await settle();
    await compose("Could we review Mia's reading goal this week?");
    expect(text()).toContain(M.states.mismatchBody.replace("{child}", "Mia"));
    expect(householdReads).toBeGreaterThan(1);
    expect(text()).toContain(M.about.replace("{child}", "Theo"));
    expect(composer()!.value).toBe("Could we review Mia's reading goal this week?");
    await act(async () => {
      byText(M.send)!.click();
    });
    await settle();
    const posts = requests.filter((r) => r.method === "POST");
    expect(posts).toHaveLength(2);
    expect(sends).toBe(2);
    for (const p of posts) expect((p.body as { forLearnerId?: string }).forLearnerId).toBe(MIA.id);
    // Refused twice; nothing landed under Theo, the draft is still here.
    expect(persisted()).toHaveLength(1);
    expect(composer()!.value).toBe("Could we review Mia's reading goal this week?");
    expect(text()).toContain(M.states.mismatchNext.replace("{child}", "Mia"));
  });
});

describe("D01 messaging probe — a 403 that names no access reason (verifier §5.2, now green)", () => {
  it("the active-role refusal (403 { error: 'Forbidden role', code: 'FORBIDDEN_ROLE' }) must not be rendered as an expired conversation", async () => {
    routes[LIST_MIA] = { status: 200, body: { threads: [threadRow("t-mia", "Ms. Rivera", MIA.id, CURRENT)] } };
    routes[MSGS] = { status: 200, body: { ...HISTORY, access: CURRENT } };
    routes[SEND] = { status: 403, body: { error: "Forbidden role", code: "FORBIDDEN_ROLE" } };
    await render();
    await compose("Thank you!");
    expect(text()).not.toContain(M.states.expiredBody);
    expect(text()).not.toContain(M.states.expiredTitle);
    expect(text()).toContain(M.states.failedTitle);
    expect(text()).toContain(M.states.rejectedBody);
    expect(composer()!.disabled).toBe(false);
    expect(composer()!.value).toBe("Thank you!");
  });
});
