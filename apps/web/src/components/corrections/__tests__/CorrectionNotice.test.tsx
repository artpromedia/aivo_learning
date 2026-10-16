// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));

import { CorrectionNotice } from "../CorrectionNotice";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let container: HTMLDivElement;
let root: Root;

async function renderNotice() {
  await act(async () => {
    root.render(<CorrectionNotice learnerId="learner-1" incidentId="incident-1" />);
  });
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
}

beforeEach(() => {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

describe("CorrectionNotice", () => {
  it("shows a generic, non-disclosing state for a 403 relationship refusal", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue({ status: 403, ok: false } as Response);
    await renderNotice();
    expect(container.textContent).toContain("notAvailable");
    expect(container.textContent).not.toContain("incident-1");
    expect(container.textContent).not.toContain("learner-1");
  });

  it("renders a calm, adult-facing explanation and saved-work reassurance", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      status: 200,
      ok: true,
      json: async () => ({
        incidentId: "incident-1",
        learnerId: "learner-1",
        affected: true,
        status: "closed",
        summary: "A scoring issue was corrected.",
        skills: [{ outcome: "recomputed", before: { estimate: 0.4 }, after: { estimate: 0.6 } }],
        humanReviewPending: true,
        asOf: "2026-10-16T00:00:00.000Z",
      }),
    } as Response);
    await renderNotice();
    expect(container.textContent).toContain("A scoring issue was corrected.");
    expect(container.textContent).toContain("savedWork");
    expect(container.textContent).toContain("reviewPending");
    expect(container.textContent).toContain("before");
    expect(container.textContent).toContain("after");
    expect(fetchSpy).toHaveBeenCalledWith(
      expect.stringContaining("/api/bff/learning/api/learning/corrections/incidents/incident-1/explanation?learnerId=learner-1"),
      expect.objectContaining({ cache: "no-store" }),
    );
  });
});
