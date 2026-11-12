// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl } from "@/test/render-with-intl";
import { DistrictSchoolProctoringCard } from "../DistrictSchoolProctoringCard";
import type { BaselineRequirementsResponse, SchoolProctoringValue } from "@/lib/api/school-proctoring";

const LEARNER_ID = "22222222-3333-4444-8555-666666666666";
const LEARNER_NAME = "Maya Lin";

function makeRequirementsPayload(
  schoolProctoring: SchoolProctoringValue,
  version = 1,
): BaselineRequirementsResponse {
  return {
    learnerId: LEARNER_ID,
    requirementSet: {
      id: `set-${version}`,
      version,
      status: "active",
      source: "district",
      startGate: "strict",
      allowParentWaiver: true,
      schoolProctoring,
      policyHash: `hash-${version}`,
      supersedesId: version > 1 ? `set-${version - 1}` : null,
    },
    requirements: [
      {
        id: "row-dist-1",
        evidenceType: "parent_intake",
        relationshipRole: "guardian",
        relationshipId: null,
        assessorUserId: null,
        requirementScope: null,
        discipline: null,
        subject: null,
        required: true,
        dueAt: null,
        source: "district",
        waiverAllowed: true,
      },
      {
        id: "row-school-1",
        evidenceType: "teacher_observation",
        relationshipRole: "teacher",
        relationshipId: null,
        assessorUserId: null,
        requirementScope: "subject_linked",
        discipline: null,
        subject: "reading",
        required: true,
        dueAt: null,
        source: "school",
        waiverAllowed: false,
      },
    ],
  };
}

const flush = async () => {
  for (let i = 0; i < 6; i += 1) {
    await act(async () => {
      await Promise.resolve();
    });
  }
};

describe("DistrictSchoolProctoringCard — all 6 required states", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
  });

  it("1 & 2 & 3: renders Off (default) with mandatory 3-sentence disclosure, shows Saving in-flight, and flips On while preserving district rows", async () => {
    let resolvePut: ((res: Response) => void) | null = null;
    const putBodies: Array<Record<string, unknown>> = [];

    vi.stubGlobal(
      "fetch",
      vi.fn((_input: unknown, init?: RequestInit) => {
        const method = init?.method ?? "GET";
        if (method === "GET") {
          return Promise.resolve(
            new Response(JSON.stringify(makeRequirementsPayload("not_permitted", 1)), {
              status: 200,
              headers: { "content-type": "application/json" },
            }),
          );
        }
        putBodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
        return new Promise<Response>((resolve) => {
          resolvePut = resolve;
        });
      }),
    );

    const view = await renderWithIntl(
      <DistrictSchoolProctoringCard learnerId={LEARNER_ID} learnerName={LEARNER_NAME} />,
    );
    await flush();
    expect(view.intlErrors).toEqual([]);

    // State 1: Off (default)
    const section = view.container.querySelector("section")!;
    expect(section.getAttribute("data-proctoring-state")).toBe("off");
    expect(section.textContent).toContain("Not permitted");
    expect(section.textContent).toContain("Default");
    // Mandatory 3-sentence disclosure covering who can run, adult-mediated recording, and guardian consent
    expect(section.textContent).toContain(
      "teachers linked to this learner and school administrators or SPED leads at their campus",
    );
    expect(section.textContent).toContain("recorded as adult-mediated");
    expect(section.textContent).toContain("Guardian consent from the family is still required");

    const toggle = section.querySelector<HTMLButtonElement>('[role="switch"]')!;
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    expect(toggle.className).toContain("min-h-[44px]");

    // Click toggle → State 3: Saving
    await act(async () => {
      toggle.click();
    });
    expect(section.getAttribute("data-proctoring-state")).toBe("saving");
    expect(toggle.disabled).toBe(true);
    expect(section.textContent).toContain("Saving");

    // Verify PUT payload preserves ONLY source === "district" row and sets schoolProctoring: "permitted"
    expect(putBodies).toHaveLength(1);
    expect(putBodies[0]).toEqual({
      requirements: [
        {
          evidenceType: "parent_intake",
          relationshipRole: "guardian",
          required: true,
          waiverAllowed: true,
        },
      ],
      schoolProctoring: "permitted",
    });

    // Resolve PUT → State 2: On
    await act(async () => {
      resolvePut!(
        new Response(JSON.stringify(makeRequirementsPayload("permitted", 2)), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      );
    });
    await flush();

    expect(section.getAttribute("data-proctoring-state")).toBe("on");
    expect(toggle.getAttribute("aria-checked")).toBe("true");
    expect(section.textContent).toContain("Permitted");
    expect(section.textContent).toContain("Updated — changes apply on the next Discovery action.");
    expect(view.intlErrors).toEqual([]);
    view.unmount();
  });

  it("4: rolls back truthfully on Save failed and retries with the intended target", async () => {
    let putAttempt = 0;

    vi.stubGlobal(
      "fetch",
      vi.fn(async (_input: unknown, init?: RequestInit) => {
        const method = init?.method ?? "GET";
        if (method === "GET") {
          return new Response(JSON.stringify(makeRequirementsPayload("not_permitted", 1)), {
            status: 200,
            headers: { "content-type": "application/json" },
          });
        }
        putAttempt += 1;
        if (putAttempt === 1) {
          return new Response(JSON.stringify({ error: "upstream_timeout" }), {
            status: 503,
            headers: { "content-type": "application/json" },
          });
        }
        return new Response(JSON.stringify(makeRequirementsPayload("permitted", 2)), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }),
    );

    const view = await renderWithIntl(
      <DistrictSchoolProctoringCard learnerId={LEARNER_ID} learnerName={LEARNER_NAME} />,
    );
    await flush();

    const toggle = view.container.querySelector<HTMLButtonElement>('[role="switch"]')!;
    await act(async () => {
      toggle.click();
    });
    await flush();

    const section = view.container.querySelector("section")!;
    expect(section.getAttribute("data-proctoring-state")).toBe("failed");
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    const alert = section.querySelector('[role="alert"]')!;
    expect(alert.textContent).toContain("Couldn't update school proctoring");
    expect(alert.textContent).toContain("The previous setting (Not permitted) is still active.");

    const retryBtn = alert.querySelector<HTMLButtonElement>("button")!;
    await act(async () => {
      retryBtn.click();
    });
    await flush();

    expect(putAttempt).toBe(2);
    expect(section.getAttribute("data-proctoring-state")).toBe("on");
    expect(toggle.getAttribute("aria-checked")).toBe("true");
    expect(view.intlErrors).toEqual([]);
    view.unmount();
  });

  it("5: renders read-only posture for a school admin without edit rights (zero switch control)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(JSON.stringify(makeRequirementsPayload("permitted", 2)), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      ),
    );

    const view = await renderWithIntl(
      <DistrictSchoolProctoringCard
        learnerId={LEARNER_ID}
        learnerName={LEARNER_NAME}
        mode="readonly"
      />,
    );
    await flush();

    const section = view.container.querySelector("section")!;
    expect(section.getAttribute("data-proctoring-state")).toBe("readonly");
    expect(section.textContent).toContain("Permitted");
    expect(section.textContent).toContain("District policy · Read-only");
    expect(section.textContent).toContain("Managed by district administration.");
    expect(section.querySelector('[role="switch"]')).toBeNull();
    expect(section.querySelectorAll("button")).toHaveLength(0);
    expect(view.intlErrors).toEqual([]);
    view.unmount();
  });

  it("6: renders refused state when the learner is not enrolled at a campus in this district", async () => {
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
      <DistrictSchoolProctoringCard learnerId={LEARNER_ID} learnerName={LEARNER_NAME} />,
    );
    await flush();

    const section = view.container.querySelector("section")!;
    expect(section.getAttribute("data-proctoring-state")).toBe("refused");
    expect(section.getAttribute("data-state-id")).toBe("perm.narrowed");
    expect(section.textContent).toContain("Outside campus scope");
    expect(section.textContent).toContain(
      "This learner is not enrolled at a campus in your district",
    );
    expect(section.querySelector('[role="switch"]')).toBeNull();
    expect(view.intlErrors).toEqual([]);
    view.unmount();
  });
});
