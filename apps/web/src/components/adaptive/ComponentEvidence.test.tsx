// @vitest-environment jsdom
import * as React from "react";
import { describe, expect, it } from "vitest";
import { renderWithIntl } from "@/test/render-with-intl";
import { ComponentEvidence } from "./SessionPanels";
import type { SessionAdaptiveSummary } from "@/lib/api/adaptive-learning";

const base = {} as SessionAdaptiveSummary;

describe("ComponentEvidence", () => {
  it("renders nothing when the server sends no component evidence", async () => {
    const { container } = await renderWithIntl(<ComponentEvidence s={base} />);
    expect(container.innerHTML).toBe("");
  });

  it("keeps recognition and independent use apart and names access support honestly", async () => {
    const s = {
      ...base,
      componentEvidence: [
        { taskId: "t1", subjectTarget: "Past tense", component: "Verb form", demand: "recognition", assistance: [], responseMethod: "tap", status: "demonstrated", uncertainty: null },
        { taskId: "t2", subjectTarget: "Past tense", component: "Verb form in a new sentence", demand: "independent", assistance: ["access"], responseMethod: "AAC", status: "uncertain", uncertainty: "1 of 3 observations" },
      ],
    } as SessionAdaptiveSummary;
    const { container } = await renderWithIntl(<ComponentEvidence s={s} />);
    const rows = container.querySelectorAll("tbody tr");
    expect(rows).toHaveLength(2);
    expect(rows[0]!.textContent).toContain("Chose from options");
    expect(rows[1]!.textContent).toContain("Made it independently");
    expect(rows[1]!.textContent).toContain("doesn't lower independence");
    expect(rows[1]!.textContent).toContain("1 of 3 observations");
  });
});
