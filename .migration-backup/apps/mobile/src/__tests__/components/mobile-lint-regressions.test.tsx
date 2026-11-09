import * as React from "react";
import { render } from "@testing-library/react-native";
import { ContributorStatusPills } from "@mobile/components/StateKit";
import { getProject } from "@mobile/lib/learning-experience/api";

const mockLxCall = jest.fn();
jest.mock("@mobile/lib/learning-experience/transport", () => ({
  lxCall: (...args: unknown[]) => mockLxCall(...args),
}));
jest.mock("@mobile/i18n", () => {
  const React = require("react") as typeof import("react");
  return {
    useTranslations: (namespace: string) => React.useMemo(
      () => (key: string, params?: Record<string, unknown>) => `${namespace}.${key}${params?.date ? `: ${params.date}` : ""}`,
      [namespace],
    ),
    useLocale: () => {
      const [locale] = React.useState("en");
      return { locale };
    },
  };
});

beforeEach(() => mockLxCall.mockReset());

it("keeps contributor hooks stable as an expiry appears and disappears", () => {
  const empty = { conflicts: null, touchedFields: null };
  const view = render(<ContributorStatusPills row={empty} />);
  expect(view.queryByTestId("contributor-status-pills")).toBeNull();
  view.rerender(<ContributorStatusPills row={{ ...empty, submission: { state: "invited", expiresAt: "2026-10-01T12:00:00Z" } }} />);
  expect(view.getByText(/team.pill.expiresOn/)).toBeTruthy();
  view.rerender(<ContributorStatusPills row={{ ...empty, submission: { state: "expired" } }} />);
  expect(view.getByText("team.pill.submission.expired")).toBeTruthy();
  view.rerender(<ContributorStatusPills row={empty} />);
  expect(view.queryByTestId("contributor-status-pills")).toBeNull();
});

it("maps revision conflicts to the project text contract", async () => {
  mockLxCall.mockResolvedValueOnce({ ok: true, data: {
    project: { id: "project-1", learnerId: "learner-1", status: "active", drivingQuestion: "What grows?" },
    artifacts: [{ id: "artifact-1", headRevisionId: "revision-1" }],
  } }).mockResolvedValueOnce({ ok: true, data: { revisions: [
    { id: "revision-1", content: { blocks: [{ type: "text", text: "Theirs" }] } },
    { id: "revision-2", content: { blocks: [{ type: "text", text: "Yours" }] } },
  ] } });
  const result = await getProject("project-1");
  expect(result.ok).toBe(true);
  if (!result.ok) throw new Error("Project load failed");
  expect(result.data.artifacts[0].conflict).toEqual({ theirs: "Theirs", yours: "Yours" });
});

it("preserves a project with no artifacts", async () => {
  mockLxCall.mockResolvedValue({ ok: true, data: { project: { id: "project-1", status: "active" }, artifacts: [] } });
  const result = await getProject("project-1");
  expect(result.ok).toBe(true);
  if (!result.ok) throw new Error("Project load failed");
  expect(result.data.artifacts).toEqual([]);
});

it("preserves a failed project read without requesting revisions", async () => {
  const failure = { ok: false, kind: "unavailable" };
  mockLxCall.mockResolvedValue(failure);
  expect(await getProject("project-1")).toBe(failure);
  expect(mockLxCall).toHaveBeenCalledTimes(1);
});
