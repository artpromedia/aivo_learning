/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TherapistContextSwitcher } from "./TherapistContextSwitcher";
import { TherapistScopeProvider, useTherapistScope } from "./TherapistScope";

const mocks = vi.hoisted(() => ({
  accessibleLearners: vi.fn(),
  caseload: vi.fn(),
  apiCaseload: vi.fn(),
  effectivePermissions: vi.fn(),
  clearExactLink: vi.fn(),
}));

vi.mock("@/lib/api", () => ({
  listCaseload: (...args: unknown[]) => mocks.apiCaseload(...args),
}));
vi.mock("@/lib/api/wire/access", () => ({
  listAccessibleLearners: (...args: unknown[]) => mocks.accessibleLearners(...args),
  listMyCaseload: (...args: unknown[]) => mocks.caseload(...args),
  getEffectivePermissions: (...args: unknown[]) => mocks.effectivePermissions(...args),
}));
vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

function ScopeProbe() {
  const scope = useTherapistScope();
  return (
    <>
      <div data-testid="scope-status">{scope.status}</div>
      <div data-testid="context-learners">
        {scope.learners.map((learner) => `${learner.learnerId}:${learner.relationship}`).join("|")}
      </div>
      <div data-testid="has-learner">{String(scope.hasLearner("learner-a"))}</div>
      <div data-testid="learner-name">{scope.nameFor("learner-a") ?? "unavailable"}</div>
      <button type="button" onClick={() => scope.selectLearner("learner-a")}>Select learner</button>
      <TherapistContextSwitcher onContextChange={mocks.clearExactLink} />
    </>
  );
}

function renderScope() {
  return render(
    <TherapistScopeProvider>
      <ScopeProbe />
    </TherapistScopeProvider>,
  );
}

describe("TherapistScope contexts", () => {
  beforeEach(() => {
    mocks.clearExactLink.mockReset();
    mocks.accessibleLearners.mockReset().mockResolvedValue({
      learners: [
        {
          learnerId: "learner-a",
          relationship: "parent_invited_therapist",
          status: "ACCEPTED",
        },
      ],
      endedGrants: [],
    });
    mocks.caseload.mockReset().mockResolvedValue({
      caseload: [
        {
          learnerId: "learner-a",
          organizationId: "org-1",
          status: "ACCEPTED",
        },
      ],
    });
    mocks.apiCaseload.mockReset().mockResolvedValue({
      status: "success",
      data: [{ id: "learner-a", name: "Alice B" }],
    });
    mocks.effectivePermissions.mockReset().mockResolvedValue({
      grants: [
        {
          id: "grant-a",
          learnerId: "learner-a",
          relationship: "district_therapist",
          organizationId: "org-1",
          status: "ACCEPTED",
          permissions: [],
        },
      ],
    });
  });

  afterEach(() => cleanup());

  it("retains a dual-relationship learner in the parent context and settles after switching", async () => {
    renderScope();

    await waitFor(() => expect(screen.getByTestId("scope-status").textContent).toBe("ready"));
    expect(screen.getByTestId("context-learners").textContent).toBe(
      "learner-a:district_therapist",
    );
    expect(screen.getByTestId("has-learner").textContent).toBe("true");
    await waitFor(() => expect(screen.getByTestId("learner-name").textContent).toBe("Alice B"));

    fireEvent.click(screen.getByRole("button", { name: "District org-1…" }));
    expect(mocks.clearExactLink).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Parent-invited learners" }));

    await waitFor(() => expect(screen.getByTestId("scope-status").textContent).toBe("ready"));
    expect(screen.getByTestId("context-learners").textContent).toBe(
      "learner-a:parent_invited_therapist",
    );
    expect(mocks.effectivePermissions).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByRole("button", { name: "Select learner" }));
    expect(screen.getByTestId("scope-status").textContent).toBe("ready");
  });

  it("settles an empty context and shows its switcher and explicit state", async () => {
    mocks.accessibleLearners.mockResolvedValue({ learners: [], endedGrants: [] });
    mocks.caseload.mockResolvedValue({
      caseload: [{ learnerId: "orphan", organizationId: null, status: "ACCEPTED" }],
    });
    mocks.apiCaseload.mockResolvedValue({ status: "success", data: [] });

    renderScope();

    expect(await screen.findByText("emptyWorkspaceTitle")).toBeTruthy();
    expect(screen.getByTestId("scope-status").textContent).toBe("ready");
    expect(screen.getByRole("button", { name: "District …" })).toBeTruthy();
    expect(mocks.effectivePermissions).not.toHaveBeenCalled();
  });
});
