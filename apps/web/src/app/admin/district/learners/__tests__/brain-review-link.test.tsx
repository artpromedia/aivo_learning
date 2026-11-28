// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import DistrictLearnersPage from "../page";

const fixtures = vi.hoisted(() => ([
  { id: "eligible", name: "Synthetic Student 02", schoolId: "school", school: { name: "School" }, parent: { email: null } },
  { id: "linked", name: "Synthetic Student 01", schoolId: "school", school: { name: "School" }, parent: { email: "parent@example.test" } },
]));

vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
vi.mock("@/lib/api/useResult", () => ({ useResult: () => ({ status: "error", reload: vi.fn() }) }));
vi.mock("@/components/admin/ui/AdminDataGrid", () => ({
  AdminDataGrid: ({ columns }: { columns: Array<{ key: string; cell: (row: typeof fixtures[number]) => ReactNode }> }) => (
    <div>{fixtures.map((row) => (
      <div key={row.id}>{columns.find((column) => column.key === "brainReview")?.cell(row)}</div>
    ))}</div>
  ),
}));

it("offers a separate brain review link for the learner without a parent email", () => {
  render(<DistrictLearnersPage />);
  const review = screen.getByRole("link", { name: "reviewLink" });
  expect(review.getAttribute("href")).toBe("/admin/district/learners/eligible/brain");
});
