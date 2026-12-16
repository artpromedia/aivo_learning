// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SponsorDashboard } from "./SponsorDashboard";

const dashboard = {
  organizationName: "Sample programme",
  minCellSize: 5,
  seats: { bought: 24, assigned: 20, active: 10, dormant: 10, available: 4, waitlisted: 0 },
  economics: { totalContractCents: 12000, costPerActiveLearnerCents: 1200 },
  term: { status: "active", daysRemaining: 14 },
};

const measured = {
  learnerCount: 20,
  suppressed: false,
  state: "ok",
  usageState: "ok",
  learningMinutes: 140,
  attendanceRatePct: 50,
};
const hidden = {
  ...measured,
  usageState: "suppressed",
  learningMinutes: null,
  attendanceRatePct: null,
};

function report(overall: object = measured, cohort: object = measured) {
  return {
    minCellSize: 5,
    windowDays: 30,
    overall,
    cohorts: [{ cohortId: "group", cohortName: "Sample cohort", ...cohort }],
  };
}

function show(readReport: () => Promise<Response>, summary = dashboard) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url.endsWith("/impact-report")) return readReport();
      if (url.endsWith("/dashboard")) return Response.json(summary);
      if (url.endsWith("/renewal-request")) return Response.json({});
      throw new Error("Unexpected request");
    }),
  );
  render(<SponsorDashboard tenantId="sample" />);
}

function row(name: RegExp) {
  return within(screen.getByRole("row", { name }))
    .getAllByRole("cell")
    .map((cell) => cell.textContent);
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("sponsor impact disclosure", () => {
  it("keeps counts separate from a withheld total and withheld cohort usage", async () => {
    show(async () =>
      Response.json(
        report(
          { ...hidden, usageSuppressionReason: "pair_lt_5" },
          { ...hidden, learnerCount: 12, usageSuppressionReason: "cohort_usage_withheld" },
        ),
      ),
    );
    await screen.findByRole("table");
    expect(row(/All sponsored/)).toEqual([
      "All sponsored learners",
      "20",
      "Withheld for privacy",
      "Withheld for privacy",
    ]);
    expect(row(/Sample cohort/)).toEqual([
      "Sample cohort",
      "12",
      "Withheld for privacy",
      "Withheld for privacy",
    ]);
  });

  it("uses small-group wording only for a small cell, including its usage", async () => {
    const small = {
      ...hidden,
      learnerCount: null,
      suppressed: true,
      state: "suppressed",
      usageSuppressionReason: "small_cell_n_lt_5",
      suppressionReason: "small_cell_n_lt_5",
    };
    show(async () => Response.json(report(small, small)));
    await screen.findByRole("table");
    for (const name of [/All sponsored/, /Sample cohort/]) {
      expect(row(name).slice(1)).toEqual(Array(3).fill("< 5 (suppressed)"));
    }
  });

  it("distinguishes empty groups from a failed usage read, even with stale figures", async () => {
    show(async () =>
      Response.json(
        report(
          { ...measured, usageState: "unavailable" },
          { ...hidden, state: "empty", usageState: "empty", learnerCount: 0 },
        ),
      ),
    );
    await screen.findByRole("table");
    expect(row(/All sponsored/).slice(1)).toEqual(["20", "Unavailable", "Unavailable"]);
    expect(row(/Sample cohort/).slice(1)).toEqual(["0", "No learners", "No learners"]);
  });

  it("shows the supplied values for ok and never displays numbers beside a suppression", async () => {
    show(async () =>
      Response.json(
        report(measured, {
          ...measured,
          usageState: "suppressed",
          usageSuppressionReason: "cohort_usage_withheld",
        }),
      ),
    );
    await screen.findByRole("table");
    expect(row(/All sponsored/).slice(1)).toEqual(["20", "140 min", "50%"]);
    expect(row(/Sample cohort/).slice(1)).toEqual([
      "20",
      "Withheld for privacy",
      "Withheld for privacy",
    ]);
  });

  it("preserves the earlier service's decisions when row usage states are absent", async () => {
    show(async () =>
      Response.json(
        report(
          { ...measured, usageState: undefined, state: "unavailable" },
          { ...measured, usageState: undefined, suppressed: true },
        ),
      ),
    );
    await screen.findByRole("table");
    expect(row(/All sponsored/).slice(1)).toEqual(["20", "Unavailable", "Unavailable"]);
    expect(row(/Sample cohort/).slice(1)).toEqual([
      "Withheld for privacy",
      "Suppressed",
      "Suppressed",
    ]);
  });

  it("does not label the whole programme as small when only the activity pair is protected", async () => {
    const summary = {
      ...dashboard,
      seats: {
        ...dashboard.seats,
        activityState: "suppressed",
        activitySuppressed: true,
        activitySuppressionReason: "small_cell_pair_lt_5",
      },
    };
    show(async () => Response.json(report()), summary);
    await screen.findByRole("table");
    expect(screen.queryByText("Withheld (< 5 learners)")).toBeNull();
    expect(screen.getAllByText("Withheld for privacy")).toHaveLength(2);
  });

  it("clears report figures on refresh failure and can retry without repeating the renewal", async () => {
    const read = vi
      .fn()
      .mockResolvedValueOnce(Response.json(report()))
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(Response.json(report({ ...measured, learningMinutes: 189 })));
    show(read);
    await screen.findByRole("table");
    fireEvent.click(screen.getByRole("button", { name: "Request renewal" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Unavailable");
    expect(screen.queryByRole("table")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await screen.findByText("189 min");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(
      vi.mocked(fetch).mock.calls.filter(([url]) => String(url).endsWith("/renewal-request")),
    ).toHaveLength(1);
  });

  it.each(["network", "http", "invalid JSON"])(
    "shows the dashboard and a retry on first %s failure",
    async (failure) => {
      show(async () => {
        if (failure === "network") throw new Error("offline");
        return failure === "http" ? new Response(null, { status: 503 }) : new Response("bad");
      });
      await screen.findByRole("heading", { name: dashboard.organizationName });
      expect((await screen.findByRole("alert")).textContent).toContain("Unavailable");
      expect(screen.getByRole("button", { name: "Retry" })).toBeTruthy();
      expect(screen.queryByRole("table")).toBeNull();
    },
  );

  it("renders a top-level heading and retry control when the sponsor dashboard source is unavailable", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(null, { status: 503 })),
    );
    render(<SponsorDashboard tenantId="sample" />);
    expect(await screen.findByRole("heading", { level: 1 })).toBeTruthy();
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Retry" })).toBeTruthy();
  });
});
