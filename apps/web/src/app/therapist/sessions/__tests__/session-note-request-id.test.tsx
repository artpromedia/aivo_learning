// @vitest-environment jsdom
/**
 * h4 (P05 review) — the web therapist Sessions composer uses the SHARED
 * per-submission idempotency key (lib/therapy/sessionNoteRequest.ts), like
 * the web Notes page and both mobile composers.
 *
 * Before: the page minted ONE key when the modal opened
 * (`${session.id}:${Date.now()}`) and cleared it only on success. So after a
 * save whose response was lost, the EDITED text went out under the key the
 * service had already stored with the earlier text:
 *   - a prep note (a draft, upcoming session) was answered 200 "saved" with
 *     the OLD text and the edit was dropped (family-svc, before h4);
 *   - family-svc now refuses that reuse (409 idempotency_key_conflict), and
 *     the page kept the key, so every later Save in the modal failed the same
 *     way until the modal was reopened.
 *
 * The fake service below applies family-svc's idempotency rule at the wire
 * boundary: a key already stored with DIFFERENT text is refused; the same key
 * with the same text is the same write.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { Result, Session } from "@/lib/contracts/types";

type SaveInput = { learnerId: string; sessionId: string; body: string; state: "draft" | "final"; clientRequestId?: string };

const h = vi.hoisted(() => ({
  toast: vi.fn(),
  save: vi.fn(),
  sessions: [] as unknown[],
}));

vi.mock("next-intl", async () => {
  const messages = (await import("../../../../../messages/en.json")).default as Record<string, unknown>;
  const lookup = (path: string): unknown =>
    path.split(".").reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), messages);
  const cache = new Map<string, (key: string, vals?: Record<string, unknown>) => string>();
  return {
    useTranslations: (ns: string) => {
      let t = cache.get(ns);
      if (!t) {
        t = (key: string, vals?: Record<string, unknown>) => {
          const raw = lookup(`${ns}.${key}`);
          if (typeof raw !== "string") throw new Error(`Missing i18n key: ${ns}.${key}`);
          return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
        };
        cache.set(ns, t);
      }
      return t;
    },
  };
});
vi.mock("@/lib/api", () => ({
  listTherapySessions: async () => ({ status: "success", data: h.sessions }),
  listSessionNotes: async () => ({ status: "success", data: [] }),
  saveSessionNote: (input: SaveInput) => h.save(input),
}));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/components/primitives/Toast", () => ({ useToast: () => ({ toast: h.toast }) }));
vi.mock("@/components/therapist/TherapistScope", () => {
  const scope = {
    status: "ready",
    caseload: { status: "success", data: [], isFetching: false, isEnabled: true, reload: vi.fn() },
    learners: [{ id: "l-1", name: "Ari" }],
    contexts: [],
    activeContextIdx: 0,
    setActiveContextIdx: () => {},
    activeLearnerId: null,
    nameFor: () => null,
  };
  return {
    useTherapistScope: () => scope,
    useTherapistExactRouteOverride: () => ({ unpinned: false, clearExactRoute: () => {} }),
    useRequestedTherapistLearner: () => ({
      scope,
      selectionLoading: false,
      unavailable: false,
    }),
  };
});
vi.mock("@/components/parent/views/GentleLessonShellSummaries", () => ({ GentleLessonShellSummariesSection: () => null }));
vi.mock("@/components/brain/GentleSessionRollup", () => ({ GentleSessionRollup: () => null }));
vi.mock("@/components/primitives/Modal", () => ({
  Modal: ({ open, children, footer }: { open: boolean; children: React.ReactNode; footer?: React.ReactNode }) =>
    open ? (
      <div data-testid="modal">
        {children}
        <div data-testid="modal-footer">{footer}</div>
      </div>
    ) : null,
}));

const LEARNER = "11111111-1111-4111-8111-111111111111";
const upcoming: Session = {
  id: "22222222-2222-4222-8222-222222222222",
  learnerId: LEARNER,
  title: "Speech Session",
  kind: "therapy",
  startsAt: new Date(Date.now() + 3 * 86_400_000).toISOString(),
  focus: "articulation",
} as Session;

/** family-svc's idempotency rule at the wire: key → the text first stored under it. */
function fakeService() {
  const stored = new Map<string, string>();
  const calls: SaveInput[] = [];
  const lose = { next: false };
  const conflictOnce = { next: false };
  h.save.mockImplementation(async (input: SaveInput): Promise<Result<unknown>> => {
    calls.push(input);
    const key = input.clientRequestId ?? "";
    if (conflictOnce.next) {
      conflictOnce.next = false;
      stored.set(key, `${input.body} (another write)`);
      return { status: "error", error: { code: "idempotency_key_conflict", message: "", ref: "AIVO-409" } };
    }
    const prior = stored.get(key);
    if (prior !== undefined && prior !== input.body) {
      return { status: "error", error: { code: "idempotency_key_conflict", message: "", ref: "AIVO-409" } };
    }
    stored.set(key, input.body);
    if (lose.next) {
      // The write landed; its response did not reach the browser.
      lose.next = false;
      return { status: "error", error: { code: "NETWORK", message: "Network error", ref: "AIVO-NET" } };
    }
    return {
      status: "success",
      data: {
        note: { id: `n-${calls.length}`, sessionId: input.sessionId, learnerId: input.learnerId, state: input.state, body: input.body, version: 1, createdAt: new Date().toISOString() },
        clearedNotesDue: false,
      },
    };
  });
  return { stored, calls, lose, conflictOnce };
}

let container: HTMLDivElement;
let root: Root;

async function flush() {
  for (let i = 0; i < 5; i++) await act(async () => { await Promise.resolve(); });
}

async function mount() {
  const { default: Page } = await import("../page");
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => { root.render(<Page />); });
  await flush();
}

function button(label: string): HTMLButtonElement {
  const b = [...container.querySelectorAll("button")].find((el) => el.textContent?.trim() === label);
  if (!b) throw new Error(`no button "${label}" in: ${container.textContent}`);
  return b as HTMLButtonElement;
}

async function click(label: string) {
  await act(async () => { button(label).click(); });
  await flush();
}

async function type(text: string) {
  const area = container.querySelector("textarea") as HTMLTextAreaElement;
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
  await act(async () => {
    setter.call(area, text);
    area.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

beforeEach(() => {
  h.toast.mockReset();
  h.save.mockReset();
  h.sessions = [upcoming];
});
afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  vi.resetModules();
});

describe("therapist Sessions composer — per-submission request ids", () => {
  it("an EDITED prep note after a lost response goes out under a fresh key and saves the edited text", async () => {
    const svc = fakeService();
    await mount();
    await click("Prep");
    await type("prep draft A");
    svc.lose.next = true;
    await click("Save");
    expect(h.toast).toHaveBeenLastCalledWith("We couldn’t save that note. Please try again.", { tone: "error" });
    expect(svc.calls).toHaveLength(1);
    expect(svc.calls[0]).toMatchObject({ state: "draft", body: "prep draft A" });

    await type("prep draft B (edited)");
    await click("Save");
    expect(svc.calls).toHaveLength(2);
    expect(svc.calls[1].body).toBe("prep draft B (edited)");
    expect(svc.calls[1].clientRequestId, "edited text must not reuse the key the earlier text is stored under").not.toBe(svc.calls[0].clientRequestId);
    expect(h.toast).toHaveBeenLastCalledWith("Session note saved", { tone: "success" });
    expect(svc.stored.get(svc.calls[1].clientRequestId!)).toBe("prep draft B (edited)");
  });

  it("a retry of the SAME text after a lost response reuses its key — the same write, not a second record", async () => {
    const svc = fakeService();
    await mount();
    await click("Prep");
    await type("prep note");
    svc.lose.next = true;
    await click("Save");
    await click("Save");
    expect(svc.calls).toHaveLength(2);
    expect(svc.calls[1].clientRequestId).toBe(svc.calls[0].clientRequestId);
    expect(h.toast).toHaveBeenLastCalledWith("Session note saved", { tone: "success" });
    // Short, opaque keys (family-svc's column is varchar(64)).
    expect(svc.calls[0].clientRequestId!.length).toBeLessThanOrEqual(64);
  });

  it("idempotency_key_conflict drops the key: the next Save goes out under a fresh one instead of failing forever", async () => {
    const svc = fakeService();
    await mount();
    await click("Prep");
    await type("prep note");
    svc.conflictOnce.next = true;
    await click("Save");
    expect(h.toast).toHaveBeenLastCalledWith("We couldn’t save that note. Please try again.", { tone: "error" });
    // The typed text is preserved for the retry.
    expect((container.querySelector("textarea") as HTMLTextAreaElement).value).toBe("prep note");
    await click("Save");
    expect(svc.calls).toHaveLength(2);
    expect(svc.calls[1].clientRequestId).not.toBe(svc.calls[0].clientRequestId);
    expect(h.toast).toHaveBeenLastCalledWith("Session note saved", { tone: "success" });
  });
});
