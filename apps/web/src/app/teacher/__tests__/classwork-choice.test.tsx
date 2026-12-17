// @vitest-environment jsdom
import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, waitFor, within } from "@testing-library/react";

const choice = vi.hoisted(() => ({ enabled: false, decide: vi.fn(), query: "" }));
vi.mock("@/components/teacher/EducatorChoice", () => ({ useEducatorChoice: () => choice.enabled }));
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: async () => ({ role: "teacher" }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({}), useSearchParams: () => new URLSearchParams(choice.query) }));
vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
vi.mock("next/link", () => ({ default: ({ children }: React.PropsWithChildren) => <span>{children}</span> }));
vi.mock("@/components/teacher/TeacherListRead", () => ({
  useTeacherList: (get: () => unknown) => ({ rows: get() }), TeacherReadFailure: () => null,
}));
vi.mock("@/lib/api/useResult", () => ({ useResult: (get: () => unknown) => ({ data: get(), status: "success" }) }));
vi.mock("@/lib/api", () => ({
  listStudentsForTeacher: () => [
    { id: "one", name: "Alex Test", initials: "AT", focus: "Reading", hasIep: true },
    { id: "two", name: "Jo Test", initials: "JT", focus: "Writing", hasIep: false },
  ],
  listTeacherRoster: () => [],
  getTeacherGradebook: () => ({
    subjects: ["Reading", "Writing"],
    learners: [{ learnerId: "one", name: "Alex Test", subjectAvgs: { Reading: 0, Writing: null }, avgMastery: 0, entries: [] }],
  }),
  listDomainReviews: async () => ({ status: "success", data: { reviews: [
    { status: "pending", responseId: "r1", reviewId: "rev1", learnerId: "one", learnerName: "Alex Test", response: "First answer", createdAt: "2026-12-14T10:05:00Z" },
    { status: "pending", responseId: "r2", reviewId: "rev2", learnerId: "two", learnerName: "Alex Test", response: "Second answer", createdAt: "2026-12-14T11:05:00Z" },
  ] } }),
  decideDomainReview: choice.decide,
}));
vi.mock("@/lib/api/k-review", () => ({ toKRubricReviewItem: () => null }));
vi.mock("@/components/learner/kindergarten/KRubricReview", () => ({ KRubricReview: () => null }));
vi.mock("@/components/adult-workspace/Entry", () => ({ AdultWorkspaceEntry: () => null }));
vi.mock("@/components/oversight/ClassOversightExceptions", () => ({ ClassOversightExceptions: () => null }));
vi.mock("@/components/discovery/StaffDiscoveryEntryCard", () => ({ StaffDiscoveryEntryCard: () => null }));
vi.mock("@/components/teacher/MasteryChip", () => ({ MasteryChip: () => null, MasteryBar: () => null, AttentionReason: () => null }));
vi.mock("@/components/primitives/Modal", () => ({
  Modal: ({ open, title }: { open: boolean; title: string }) => open ? <div role="dialog">{title}</div> : null,
}));
vi.mock("@/lib/time", () => ({ formatDate: String }));
vi.mock("@/components/states/ErrorState", () => ({ ErrorState: () => null }));
vi.mock("@/components/states/TeacherStateRegion", () => ({ TeacherStateRegion: ({ children }: React.PropsWithChildren) => <>{children}</> }));

import Students from "../students/page";
import Gradebook from "../gradebook/page";
import Reviews from "../review-queue/page";

describe("educator layout choice in classwork", () => {
  beforeEach(() => {
    choice.enabled = true;
    choice.query = "";
    choice.decide.mockReset().mockResolvedValue({ status: "error" });
  });
  afterEach(cleanup);

  it("keeps the two original grids and direct decision with the switch off", async () => {
    choice.enabled = false;
    const view = render(<>{await Students()}<Gradebook /><Reviews /></>);
    expect(view.queryAllByRole("table")).toHaveLength(0);
    expect(view.queryByRole("searchbox")).toBeNull();
    fireEvent.click((await view.findAllByText("confirm"))[0]!);
    expect(choice.decide).toHaveBeenCalledWith("r1", { decision: "confirmed", score: { correct: true } });
  });

  it.each([false, true])("keeps classwork data and labels scrollable tables when enabled=%s", async (enabled) => {
    choice.enabled = enabled;
    for (const page of [await Students(), <Gradebook key="grades" />]) {
      const view = render(page);
      expect(view.getByText("Alex Test")).toBeTruthy();
      expect(view.getAllByText("Reading").length).toBeGreaterThan(0);
      if (enabled) {
        const table = view.getByRole("table", { name: "title" });
        expect(table.querySelector("caption")?.textContent).toBe("title");
        const region = table.closest('[role="region"]');
        expect(region?.getAttribute("aria-label")).toBe("title");
        expect(region?.getAttribute("tabindex")).toBe("0");
        expect(within(table).getByRole("rowheader", { name: /Alex Test/ })).toBeTruthy();
      } else {
        expect(view.queryByRole("table")).toBeNull();
        expect(view.getByText("colStudent")).toBeTruthy();
      }
      view.unmount();
    }
  });

  it("searches and filters the authorized roster locally and preserves the open action", async () => {
    const view = render(await Students());
    const table = view.getByRole("table");
    expect(table.querySelectorAll("tbody th[scope=row]")).toHaveLength(2);
    fireEvent.change(view.getByRole("searchbox"), { target: { value: "jt" } });
    expect(table.textContent).not.toContain("Alex Test");
    fireEvent.click(within(table).getByRole("button"));
    expect(view.getByRole("dialog").textContent).toContain("Jo Test");
    fireEvent.change(view.getByRole("combobox"), { target: { value: "Reading" } });
    expect(view.getByRole("status").textContent).toContain("noMatches");
    fireEvent.click(view.getByText("reset"));
    expect(table.querySelectorAll("tbody th")).toHaveLength(2);
  });

  it("gives each grade a subject and row header, keeping no evidence apart from a measured zero", () => {
    const view = render(<Gradebook />);
    const table = view.getByRole("table");
    expect(table.querySelectorAll("thead th[scope=col]")).toHaveLength(4);
    expect(table.querySelector("tbody th[scope=row]")?.textContent).toContain("Alex Test");
    expect(table.querySelector("tbody td")?.textContent).toBe("0%");
    expect(table.querySelectorAll("tbody td")[1]?.textContent).toContain("noObservations");
    expect(table.querySelector("tfoot th")?.textContent).toBe("classAverage");
    fireEvent.click(within(table).getByRole("button"));
    expect(view.getByRole("dialog").textContent).toContain("Alex Test");
  });

  it.each(["confirm", "confirmIncorrect", "reject"])("requires a second action for %s and permits cancellation", async (label) => {
    const view = render(<Reviews />);
    fireEvent.click((await view.findAllByText(label))[1]!);
    expect(view.getAllByText("Alex Test")).toHaveLength(3);
    expect(choice.decide).not.toHaveBeenCalled();
    fireEvent.click(view.getByText("actions.cancel"));
    expect(choice.decide).not.toHaveBeenCalled();
    fireEvent.click(view.getAllByText(label)[1]!);
    fireEvent.click(view.getByText("saveDecision"));
    await waitFor(() => expect(choice.decide).toHaveBeenCalledTimes(1));
    expect(choice.decide).toHaveBeenCalledWith("r2", label === "reject" ? { decision: "rejected" } : { decision: "confirmed", score: { correct: label === "confirm" } });
  });
});
