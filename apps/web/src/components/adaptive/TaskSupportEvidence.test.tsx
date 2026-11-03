// @vitest-environment jsdom
import * as React from "react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act } from "react";
import { describe, expect, it, vi } from "vitest";
import { renderWithIntl } from "@/test/render-with-intl";
import type { AdultTaskEvidence } from "@/lib/api/adaptive-learning";

const getLearnerTaskEvidence = vi.fn();
vi.mock("@/lib/api/adaptive-learning", async (orig) => ({
  ...(await orig<typeof import("@/lib/api/adaptive-learning")>()),
  getLearnerTaskEvidence: (...a: unknown[]) => getLearnerTaskEvidence(...a),
}));
const { TaskSupportEvidence } = await import("./SessionPanels");

const FIX = resolve(__dirname, "../../../../../docs/learning-experience/task-support/envelopes/adult-evidence.200.json");
const fixture = () => JSON.parse(readFileSync(FIX, "utf8")) as AdultTaskEvidence;

async function view(result: unknown) {
  getLearnerTaskEvidence.mockResolvedValue(result);
  const r = await renderWithIntl(<TaskSupportEvidence learnerId="l1" />);
  await act(async () => {});
  return r;
}

describe("TaskSupportEvidence (task-support@v1 adult route)", () => {
  it("renders nothing when the route refuses or is unavailable", async () => {
    const r = await view({ status: "error", error: { code: "relationship_required", message: "x" } });
    expect(r.container.innerHTML).toBe("");
  });

  it("keeps demand, support and mastery apart from the server receipt", async () => {
    const r = await view({ status: "success", data: fixture() });
    const rows = [...r.container.querySelectorAll("tbody tr")];
    expect(rows.length).toBeGreaterThan(0);
    const region = r.container.querySelector('[data-testid="component-evidence"]')!.parentElement!;
    expect(region.getAttribute("tabindex")).toBe("0");
    expect(region.getAttribute("role")).toBe("region");
    expect(region.getAttribute("aria-label")).toBeTruthy();
    const relationship = rows.find((x) => x.textContent?.includes("How the numbers are related"))!;
    expect(relationship.textContent).toContain("Built with a frame");
    expect(relationship.textContent).toContain("With support");
    expect(relationship.textContent).toContain("Doesn't count toward mastery");
    expect(relationship.textContent).toContain("doesn't lower independence");
    expect(relationship.textContent).toContain("Approved item");
    expect(r.intlErrors).toEqual([]);
  });

  it("never presents an unreviewed item as approved curriculum and keeps uncertainty visible", async () => {
    const data = fixture();
    data.receipts[0]!.itemReviewStatus = "in_review";
    data.receipts[0]!.evidence.dimensions[0]!.status = "uncertain";
    const r = await view({ status: "success", data });
    expect(r.container.textContent).toContain("Not approved curriculum (status: in_review)");
    expect(r.container.textContent).not.toContain("Approved item");
    expect(r.container.textContent).toContain("Not enough evidence yet");
  });
});
