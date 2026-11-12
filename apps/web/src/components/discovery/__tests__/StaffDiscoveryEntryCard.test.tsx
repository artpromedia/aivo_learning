// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl } from "@/test/render-with-intl";
import { StaffDiscoveryEntryCard } from "../StaffDiscoveryEntryCard";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) =>
    React.createElement("a", { href, ...rest }, children),
}));

const LEARNER_ID = "33333333-4444-4555-8666-777777777777";
const LEARNER_NAME = "Maya";
const RETURN_TO = `/teacher/students/${LEARNER_ID}/adaptive`;

const flush = async () => {
  for (let i = 0; i < 6; i += 1) {
    await act(async () => {
      await Promise.resolve();
    });
  }
};

describe("StaffDiscoveryEntryCard — all 5 required Staff Entry states", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
  });

  it("1: permitted & not started renders Start Discovery action and adult-mediated framing", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            projectionVersion: "2026-04-discovery-state-v1",
            learnerId: LEARNER_ID,
            state: "startable",
            sessionId: null,
            evaluatedAt: "2026-11-12T10:00:00.000Z",
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      ),
    );

    const view = await renderWithIntl(
      <StaffDiscoveryEntryCard
        learnerId={LEARNER_ID}
        learnerName={LEARNER_NAME}
        returnTo={RETURN_TO}
      />,
    );
    await flush();
    expect(view.intlErrors).toEqual([]);

    const section = view.container.querySelector("section")!;
    expect(section.getAttribute("data-staff-discovery-state")).toBe("startable");
    expect(section.textContent).toContain("School proctoring permitted");
    expect(section.textContent).toContain("Responses are recorded as adult-mediated.");

    const link = section.querySelector<HTMLAnchorElement>("a")!;
    expect(link.textContent).toContain("Start Discovery with Maya");
    expect(link.getAttribute("href")).toBe(
      `/discovery/${LEARNER_ID}?name=Maya&returnTo=${encodeURIComponent(RETURN_TO)}`,
    );
    view.unmount();
  });

  it("2: permitted & in progress renders Resume Discovery action", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            projectionVersion: "2026-04-discovery-state-v1",
            learnerId: LEARNER_ID,
            state: "in_progress",
            sessionId: "sess-123",
            evaluatedAt: "2026-11-12T10:00:00.000Z",
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      ),
    );

    const view = await renderWithIntl(
      <StaffDiscoveryEntryCard
        learnerId={LEARNER_ID}
        learnerName={LEARNER_NAME}
        returnTo={RETURN_TO}
      />,
    );
    await flush();

    const section = view.container.querySelector("section")!;
    expect(section.getAttribute("data-staff-discovery-state")).toBe("in-progress");
    expect(section.textContent).toContain("In progress");

    const link = section.querySelector<HTMLAnchorElement>("a")!;
    expect(link.textContent).toContain("Resume Discovery");
    expect(link.getAttribute("href")).toContain("resume=1");
    expect(view.intlErrors).toEqual([]);
    view.unmount();
  });

  it("3: not permitted renders a single plain line saying the district has not enabled it and zero action", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            error: "assessment_capability_denied",
            reason: "input_only_contributor",
            permitted: ["adult_instrument"],
          }),
          { status: 403, headers: { "content-type": "application/json" } },
        ),
      ),
    );

    const view = await renderWithIntl(
      <StaffDiscoveryEntryCard
        learnerId={LEARNER_ID}
        learnerName={LEARNER_NAME}
        returnTo={RETURN_TO}
      />,
    );
    await flush();

    const section = view.container.querySelector("section")!;
    expect(section.getAttribute("data-staff-discovery-state")).toBe("not-permitted");
    expect(section.textContent).toContain(
      "Your district has not enabled school proctoring for this learner's Discovery.",
    );
    expect(section.querySelector("a")).toBeNull();
    expect(section.querySelector("button")).toBeNull();
    expect(view.intlErrors).toEqual([]);
    view.unmount();
  });

  it("4: consent missing / waiting shows 'Waiting on the family' with no further reason or adult names", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            projectionVersion: "2026-04-discovery-state-v1",
            learnerId: LEARNER_ID,
            state: "waiting",
            blockedReason: "awaiting_guardian_consent",
            blockerCodes: ["guardian_consent:Jordan Lin"],
            sessionId: null,
            evaluatedAt: "2026-11-12T10:00:00.000Z",
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      ),
    );

    const view = await renderWithIntl(
      <StaffDiscoveryEntryCard
        learnerId={LEARNER_ID}
        learnerName={LEARNER_NAME}
        returnTo={RETURN_TO}
      />,
    );
    await flush();

    const section = view.container.querySelector("section")!;
    expect(section.getAttribute("data-staff-discovery-state")).toBe("waiting");
    expect(section.textContent).toContain("Waiting on the family before Discovery can start.");
    // Privacy rule: never leak consent details or other adults' names
    expect(section.textContent).not.toContain("consent");
    expect(section.textContent).not.toContain("Jordan Lin");
    expect(section.querySelector("a")).toBeNull();
    expect(section.querySelector("button")).toBeNull();
    expect(view.intlErrors).toEqual([]);
    view.unmount();
  });

  it("5: learner not in this staff member's scope renders no entry at all", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(JSON.stringify({ error: "forbidden" }), {
          status: 403,
          headers: { "content-type": "application/json" },
        }),
      ),
    );

    const view = await renderWithIntl(
      <StaffDiscoveryEntryCard
        learnerId={LEARNER_ID}
        learnerName={LEARNER_NAME}
        returnTo={RETURN_TO}
      />,
    );
    await flush();

    expect(view.container.innerHTML).toBe("");
    expect(view.intlErrors).toEqual([]);
    view.unmount();
  });
});
