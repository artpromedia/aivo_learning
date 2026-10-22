// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

vi.mock("next-intl", () => ({
  useTranslations: (ns: string) => (key: string) => `${ns}.${key}`,
}));
const api = vi.hoisted(() => ({
  getLearnerOversight: vi.fn(),
  getSubjectOversight: vi.fn(),
  getClassOversightExceptions: vi.fn(),
  runOversightAction: vi.fn(),
  oversightActionHref: (r: string) => (r.startsWith("/api/learning/") ? `/bff${r}` : null),
}));
vi.mock("@/lib/api/profile-visibility", () => api);

import { OversightPanel } from "./OversightPanel";
import { ClassOversightExceptions } from "./ClassOversightExceptions";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
let host: HTMLDivElement | null = null;
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  vi.clearAllMocks();
});
async function mount(el: React.ReactElement) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root!.render(el));
  await act(async () => {});
  return host;
}

describe("OversightPanel", () => {
  it("a failed read is a retryable unavailable state, never zero progress or an empty panel", async () => {
    api.getLearnerOversight.mockResolvedValue({ status: "error", error: { code: "SERVICE_UNREACHABLE", message: "x", ref: "r" } });
    const el = await mount(<OversightPanel learnerId="l1" />);
    expect(el.querySelector('[data-testid="oversight-panel"]')).not.toBeNull();
    expect(el.querySelector('[data-state="service_unavailable"]')).not.toBeNull();
    expect(el.textContent).toContain("oversight.retry");
    expect(el.textContent).not.toMatch(/0%/);
  });

  it("a refusal is unauthorized with no retry", async () => {
    api.getLearnerOversight.mockResolvedValue({ status: "error", error: { code: "SVC_403", message: "x", ref: "r" } });
    const el = await mount(<OversightPanel learnerId="l1" />);
    expect(el.querySelector('[data-state="unauthorized"]')).not.toBeNull();
    expect(el.textContent).not.toContain("oversight.retry");
  });

  it("renders subjects with their own server state, and an empty list as no data", async () => {
    api.getLearnerOversight.mockResolvedValue({
      status: "success",
      data: {
        subjects: { state: "live", data: [
          { tutorSlug: "nova", subject: "math", state: "partial", reason: "partial", objectiveText: "Add fractions", lastActivityAt: null, openGaps: 1 },
          { tutorSlug: "sage", subject: "reading", state: "unavailable", reason: "unavailable_support", objectiveText: null, lastActivityAt: null, openGaps: 0 },
        ] },
        corrections: { state: "live", data: [] },
      },
    });
    const el = await mount(<OversightPanel learnerId="l1" />);
    const rows = el.querySelectorAll('[data-testid="oversight-subject"]');
    expect(rows).toHaveLength(2);
    expect(rows[0]!.querySelector('[data-state="partial"]')).not.toBeNull();
    expect(rows[1]!.querySelector('[data-state="unavailable_support"]')).not.toBeNull();
  });

  it("a live subject with no activity reads as no data, never 'up to date'", async () => {
    api.getLearnerOversight.mockResolvedValue({
      status: "success",
      data: {
        subjects: { state: "live", data: [{ tutorSlug: "echo", subject: "social studies", state: "live", objectiveText: null, lastActivityAt: null, openGaps: 0 }] },
        corrections: { state: "live", data: [] },
      },
    });
    const el = await mount(<OversightPanel learnerId="l1" />);
    expect(el.querySelector('[data-testid="oversight-subject"] [data-state="no_data"]')).not.toBeNull();
  });
});

describe("ClassOversightExceptions", () => {
  it("keeps roster order and never reads unreadable learners as having no exceptions", async () => {
    api.getClassOversightExceptions.mockResolvedValue({
      status: "success",
      data: {
        classroomId: "c1",
        ordering: "display_name",
        learners: [
          { learnerId: "a", displayName: "Ava", exceptions: [{ kind: "support_unavailable", tutorSlug: "nova", since: null }] },
          { learnerId: "b", displayName: "Ben", exceptions: [] },
          { learnerId: "c", displayName: "Cy", exceptions: [{ kind: "content_gap", tutorSlug: "sage", since: null }] },
        ],
        unavailable: [{ learnerId: "d", reason: "service_unavailable" }],
      },
    });
    const el = await mount(<ClassOversightExceptions classroomId="c1" />);
    const names = [...el.querySelectorAll('[data-testid="class-exception-learner"] a')].map((a) => a.textContent);
    expect(names).toEqual(["Ava", "Cy"]);
    expect(el.querySelector('[data-testid="class-exceptions-unavailable"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="class-exceptions-none"]')).toBeNull();
  });
});
