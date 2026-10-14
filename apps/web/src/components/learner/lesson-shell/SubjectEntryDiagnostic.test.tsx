// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { SubjectEntryDiagnostic } from "./SubjectEntryDiagnostic";
import { useSubjectEntryDiagnostic } from "@/lib/lesson-shell/useSubjectEntryDiagnostic";
import { jsonCall } from "@/lib/api/lesson-shell";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("@/lib/api/lesson-shell", () => ({ jsonCall: vi.fn() }));
const call = vi.mocked(jsonCall);
const entry = {
  version: "subject-entry/1",
  attemptId: "attempt",
  subject: "music",
  status: "IN_PROGRESS",
  objective: "Compare patterns",
  prompt: "Describe a pattern",
  accommodationRule: "Partner transcription is allowed",
  exactGradeEquivalent: null,
};
let root: Root | undefined, host: HTMLDivElement;
async function render(ui: React.ReactElement) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root!.render(ui));
}
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  vi.resetAllMocks();
});

it("the optional check never blocks learning on a service outage or invents completion", async () => {
  call.mockResolvedValue({
    status: "error",
    error: { code: "UNAVAILABLE", message: "unavailable", ref: "synthetic" },
  });
  await render(<SubjectEntryDiagnostic sessionId="session" />);
  expect(host.textContent).toContain("keep learning with support");
  expect(host.querySelector('[role="alert"]')?.textContent).toContain(
    "could not be saved or loaded",
  );
  expect(host.querySelector('[role="status"]')).toBeNull();
  expect(host.textContent).toContain("Optional one-task check");
});

it("work is collapsed by default; completion is pending review, never a grade", async () => {
  call.mockResolvedValue({ status: "success", data: entry } as any);
  await render(<SubjectEntryDiagnostic sessionId="session" />);
  expect(host.querySelector("textarea")).toBeNull();
  act(() =>
    (host.querySelector("button[aria-expanded]") as HTMLButtonElement).click(),
  );
  expect(host.textContent).toContain(entry.prompt);
  expect(
    host.querySelector('option[value="partner_transcribed"]'),
  ).not.toBeNull();
  call.mockResolvedValue({
    status: "success",
    data: { ...entry, status: "COMPLETED" },
  } as any);
  await act(async () =>
    root!.render(<SubjectEntryDiagnostic sessionId="next-session" />),
  );
  expect(host.querySelector('[role="status"]')?.textContent).toContain(
    "saved for review",
  );
  expect(host.textContent).toContain("No grade or diagnosis");
});

it("the shipping shared hook submits only work/support to the canonical assessment BFF", async () => {
  call.mockResolvedValueOnce({ status: "success", data: entry } as any);
  let hook!: ReturnType<typeof useSubjectEntryDiagnostic>;
  function Harness() {
    hook = useSubjectEntryDiagnostic("session");
    return null;
  }
  await render(<Harness />);
  call.mockResolvedValueOnce({
    status: "success",
    data: { ...entry, status: "COMPLETED" },
  } as any);
  await act(async () => {
    await hook.submit("Learner words", "partner_transcribed");
  });
  expect(call).toHaveBeenLastCalledWith(
    "/api/bff/assessment/api/assessment/subject-entry/attempt/respond",
    { work: "Learner words", assistance: "partner_transcribed" },
  );
  expect(hook.entry?.status).toBe("COMPLETED");
});

it("a late save from a prior lesson cannot mark the current lesson's work complete", async () => {
  call.mockResolvedValueOnce({ status: "success", data: entry } as any);
  let hook!: ReturnType<typeof useSubjectEntryDiagnostic>;
  function Harness({ id }: { id: string }) {
    hook = useSubjectEntryDiagnostic(id);
    return null;
  }
  await render(<Harness id="old-session" />);
  let finish!: (result: any) => void;
  call.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  let pending!: Promise<void>;
  act(() => {
    pending = hook.submit("Old work", "supported");
  });
  call.mockResolvedValueOnce({
    status: "success",
    data: { ...entry, attemptId: "next-attempt" },
  } as any);
  await act(async () => root!.render(<Harness id="next-session" />));
  await act(async () => {
    finish({ status: "success", data: { ...entry, status: "COMPLETED" } });
    await pending;
  });
  expect(hook.entry?.attemptId).toBe("next-attempt");
  expect(hook.entry?.status).toBe("IN_PROGRESS");
});
