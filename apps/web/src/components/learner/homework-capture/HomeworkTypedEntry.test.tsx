// @vitest-environment jsdom
/**
 * HW-06 / E2E-02 (CC-1): typed homework on /learner/homework becomes a
 * Homework Helper assignment through tutor-svc upload with `textInput`, and
 * opens the same workspace an uploaded page opens.
 *
 * Rendered through the real HomeworkIntakeClient under the real next-intl
 * provider and English catalog, with the REAL api transport (src/lib/api,
 * wire/transport.ts) against a stubbed `fetch`. Only the router, the learner
 * presentation hook and the unrelated "assigned to you" card are stubbed.
 */
import * as React from "react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl, type IntlRender } from "@/test/render-with-intl";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/hooks/useLearnerPresentation", () => ({ useLearnerPresentation: () => ({ resolution: { mode: "standard" } }) }));
vi.mock("@/components/learner/assignments/AssignedToYou", () => ({ AssignedToYou: () => null }));

import { HomeworkIntakeClient } from "../HomeworkIntakeClient";

type Reply = { status: number; body: unknown };
type Call = { method: string; url: string; body: unknown; headers: Record<string, string> };

let ocr: "available" | "unavailable" = "unavailable";
let uploadReplies: Reply[] = [];
let calls: Call[] = [];

function json(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers({ "content-type": "application/json" }),
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as unknown as Response;
}

function stubFetch() {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: unknown, init?: RequestInit) => {
      const url = String(input);
      const method = (init?.method ?? "GET").toUpperCase();
      const headers = Object.fromEntries(new Headers(init?.headers ?? {}).entries());
      let body: unknown = null;
      try {
        body = typeof init?.body === "string" ? JSON.parse(init.body) : null;
      } catch {
        body = init?.body ?? null;
      }
      calls.push({ method, url, body, headers });
      if (url.includes("/api/bff/tutor/api/tutors/homework/capabilities")) {
        return json(200, {
          contract: "homework-capabilities/1",
          ocr,
          ocrReason: ocr === "available" ? null : "model_not_served",
          typedEntry: true,
          helperChat: { contract: "homework-help-availability/1", state: "available", reason: null, nextStep: null, servedBy: "owned" },
          pdf: { textLayer: true, scanned: false, maxPages: 10 },
        });
      }
      if (url.includes("/api/bff/tutor/api/tutors/homework/learner/")) return json(200, { assignments: [] });
      if (method === "POST" && url.includes("/api/bff/tutor/api/tutors/homework/upload")) {
        const reply = uploadReplies.shift() ?? { status: 503, body: { error: "Homework upload failed" } };
        return json(reply.status, reply.body);
      }
      return json(404, { error: "not_found" });
    }),
  );
}

const typedAssignment = (overrides: Record<string, unknown> = {}) => ({
  assignment: {
    id: "hw-typed-1",
    subject: "math",
    status: "READY",
    detectedSubject: "MATH",
    problemCount: 1,
    adaptedCount: 1,
    adaptation: { state: "adapted", reason: null },
    createdAt: "2026-11-29T00:00:00Z",
    version: 1,
    artifactId: null,
    confirmation: {
      contract: "homework-confirmation/1",
      assignmentVersion: 1,
      source: { artifactId: null },
      unconfirmedCount: 0,
      items: [
        {
          itemNumber: "1",
          questionIndex: 0,
          questionId: "typed-q-1",
          questionRevision: 1,
          status: "confirmed",
          reason: null,
          needsConfirmation: false,
          coachingBlocked: false,
          question: { text: "What is 3/4 minus 1/8?", choices: [], visualSupports: [] },
        },
      ],
    },
    ...overrides,
  },
});

let r: IntlRender | null = null;

async function settle() {
  for (let i = 0; i < 12; i++) await act(async () => { await new Promise((done) => setTimeout(done, 0)); });
}

async function render() {
  r = await renderWithIntl(<HomeworkIntakeClient learnerId="learner-1" speechCaptureEnabled={false} />);
  await settle();
}

const q = (selector: string) => r!.container.querySelector(selector);
const uploads = () => calls.filter((c) => c.method === "POST" && c.url.includes("/api/tutors/homework/upload"));

async function typeAndSend(words: string) {
  const box = q("#hw-text") as HTMLTextAreaElement;
  expect(box).toBeTruthy();
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
    setter.call(box, words);
    box.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => {
    (q('[data-testid="hw-typed-send"]') as HTMLButtonElement).click();
  });
  await settle();
  return box;
}

beforeEach(() => {
  ocr = "unavailable";
  uploadReplies = [];
  calls = [];
  push.mockReset();
  stubFetch();
});
afterEach(() => {
  r?.unmount();
  r = null;
  vi.unstubAllGlobals();
});

describe("typed homework goes to the Homework Helper (HW-06)", () => {
  it("posts the typed words to the upload route with textInput and opens the assignment", async () => {
    uploadReplies = [{ status: 200, body: typedAssignment() }];
    await render();
    await typeAndSend("What is 3/4 minus 1/8?");

    expect(uploads()).toHaveLength(1);
    const [upload] = uploads();
    expect(upload.body).toEqual({
      learnerId: "learner-1",
      textInput: "What is 3/4 minus 1/8?",
      confirmationContract: "homework-confirmation/1",
    });
    expect(upload.headers["idempotency-key"]).toMatch(/^hw-typed-/);
    // Never the lesson-shell intake for typed words.
    expect(calls.some((c) => c.url.includes("lesson-shell/homework/intake"))).toBe(false);
    expect(push).toHaveBeenCalledTimes(1);
    const target = new URL(push.mock.calls[0][0] as string, "https://aivo.test");
    expect(target.pathname).toBe("/learner/homework/hw-typed-1");
    expect(JSON.parse(target.searchParams.get("confirmedItems") ?? "[]")).toEqual([
      { itemNumber: "1", questionIndex: 0, questionId: "typed-q-1", questionRevision: 1 },
    ]);
    expect(r!.intlErrors).toEqual([]);
  });

  it("an unadapted assignment still opens", async () => {
    uploadReplies = [{ status: 200, body: typedAssignment({ adaptedCount: 0, adaptation: { state: "unadapted", reason: "adapter_unavailable" } }) }];
    await render();
    await typeAndSend("Name three states of matter.");
    expect(new URL(push.mock.calls[0][0] as string, "https://aivo.test").pathname).toBe("/learner/homework/hw-typed-1");
  });

  it("a failed send keeps the words in the box and offers a retry that sends the same request", async () => {
    uploadReplies = [
      { status: 503, body: { error: "Homework upload failed" } },
      { status: 200, body: typedAssignment() },
    ];
    await render();
    const box = await typeAndSend("What is 3/4 minus 1/8?");

    const error = q('[data-testid="hw-typed-error"]');
    expect(error?.getAttribute("data-reason")).toBe("send");
    expect(error?.textContent).toContain("That didn't send. Your words are still here, so you can try again.");
    expect(r!.container.textContent).not.toMatch(/503|SVC_|Homework upload failed/);
    expect(box.value).toBe("What is 3/4 minus 1/8?");
    expect(push).not.toHaveBeenCalled();

    await act(async () => {
      (q('[data-testid="hw-typed-retry"]') as HTMLButtonElement).click();
    });
    await settle();
    expect(uploads()).toHaveLength(2);
    expect(uploads()[1].body).toEqual(uploads()[0].body);
    expect(uploads()[1].headers["idempotency-key"]).toBe(uploads()[0].headers["idempotency-key"]);
    expect(q('[data-testid="hw-typed-error"]')).toBeNull();
    expect(new URL(push.mock.calls[0][0] as string, "https://aivo.test").pathname).toBe("/learner/homework/hw-typed-1");
  });

  it("a network failure is the same retryable message", async () => {
    await render();
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("network down"); }));
    const box = await typeAndSend("What is 3/4 minus 1/8?");
    expect(q('[data-testid="hw-typed-error"]')?.getAttribute("data-reason")).toBe("send");
    expect(q('[data-testid="hw-typed-retry"]')).not.toBeNull();
    expect(box.value).toBe("What is 3/4 minus 1/8?");
  });

  it("words with no question in them say so, keep the words, and offer no blind retry", async () => {
    uploadReplies = [{ status: 200, body: typedAssignment({ status: "FAILED", problemCount: 0, adaptedCount: 0, confirmation: undefined }) }];
    await render();
    const box = await typeAndSend("hello");
    expect(q('[data-testid="hw-typed-error"]')?.getAttribute("data-reason")).toBe("no_question");
    expect(q('[data-testid="hw-typed-error"]')?.textContent).toContain("I couldn't find a question in that.");
    expect(q('[data-testid="hw-typed-retry"]')).toBeNull();
    expect(box.value).toBe("hello");
    expect(push).not.toHaveBeenCalled();
  });

  it("a subject chip still starts the tutor's homework shell from the subject alone, never the typed words", async () => {
    await render();
    const box = q("#hw-text") as HTMLTextAreaElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
      setter.call(box, "some typed words");
      box.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const math = Array.from(r!.container.querySelectorAll("button")).find((b) => b.textContent?.trim() === "Math") as HTMLButtonElement;
    await act(async () => math.click());
    await settle();
    const intakeCalls = calls.filter((c) => c.url.includes("lesson-shell/homework/intake"));
    expect(intakeCalls.length).toBeGreaterThan(0);
    for (const call of intakeCalls) expect(call.body).toEqual({ learnerId: "learner-1", subject: "math" });
    expect(uploads()).toHaveLength(0);
  });

  it("camera and gallery are unchanged: offered only when capabilities say photos can be read", async () => {
    await render();
    expect(q('[data-testid="hw-camera-input"]')).toBeNull();
    expect(q('[data-testid="hw-gallery-input"]')).toBeNull();
    expect(q('[data-testid="hw-photo-unavailable"]')?.textContent).toBe(
      "Photo reading is off right now. Type your homework, or upload a PDF that has text.",
    );
    r!.unmount();
    ocr = "available";
    await render();
    expect(q('[data-testid="hw-camera-input"]')).not.toBeNull();
    expect(q('[data-testid="hw-gallery-input"]')).not.toBeNull();
    expect(q('[data-testid="hw-photo-unavailable"]')).toBeNull();
    expect(calls.filter((c) => c.url.includes("/homework/capabilities")).every((c) => c.url.includes("learnerId=learner-1"))).toBe(true);
  });
});
