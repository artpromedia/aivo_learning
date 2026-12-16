/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import en from "../../../messages/en.json";
import Reports from "@/app/teacher/reports/page";
import Students from "@/components/teacher/TeacherStudentsClient";
import { ParaprofessionalStudentsList } from "@/components/teacher/ParaprofessionalStudentsList";
import Adaptive from "@/app/teacher/students/[learnerId]/adaptive/TeacherAdaptiveView";
import Assignments from "@/app/teacher/assignments/page";
import Quizzes from "@/app/teacher/quizzes/page";
import Gradebook from "@/app/teacher/gradebook/page";
import { AssignmentEditModal } from "./AssignmentEditModal";

// Leave useResult, the state panels, teacher UI and translations intact. A retry
// must invoke the failed API again, not simply hide a message on the screen.
const api = vi.hoisted(() => ({
  getTeacherReportKpis: vi.fn(), listTeacherReports: vi.fn(),
  listStudentsForTeacher: vi.fn(), listTeacherRoster: vi.fn(),
  listGradeCategories: vi.fn(), listGradeAssignments: vi.fn(),
  getPointsGradebook: vi.fn(), getGradePolicy: vi.fn(), updateGradeAssignment: vi.fn(),
  getTeacherGradebook: vi.fn(), listQuizzes: vi.fn(), updateQuiz: vi.fn(),
}));
const toast = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api", () => api);
vi.mock("next/navigation", () => ({ useParams: () => ({ learnerId: "s1" }), useRouter: () => ({}) }));
vi.mock("@/components/primitives/Toast", () => ({ useToast: () => ({ toast }) }));
vi.mock("@/components/primitives/Modal", () => ({
  Modal: ({ open, children, footer }: { open: boolean; children: ReactNode; footer?: ReactNode }) =>
    open ? <div role="dialog">{children}{footer}</div> : null,
}));
vi.mock("@/components/adult-workspace/Entry", () => ({ AdultWorkspaceEntry: () => null }));
vi.mock("@/components/teacher/AdaptiveAssignmentsSection", () => ({ AdaptiveAssignmentsSection: () => null }));
vi.mock("@/components/teacher/CategoryEditorRow", () => ({ CategoryEditorRow: () => null }));
vi.mock("@/components/teacher/QuizDeleteFlow", () => ({ QuizDeleteFlow: () => null, QUIZ_DELETED_BANNER_KEY: "deleted" }));
vi.mock("@/components/oversight/ClassOversightExceptions", () => ({ ClassOversightExceptions: () => null }));
vi.mock("@/components/discovery/StaffDiscoveryEntryCard", () => ({ StaffDiscoveryEntryCard: () => null }));
vi.mock("@/components/oversight/OversightPanel", () => ({ OversightPanel: () => null }));
vi.mock("@/components/brain/FindingsFeed", () => ({ FindingsFeed: () => null }));
vi.mock("@/components/brain/ReteachLedgerPanel", () => ({ ReteachLedgerPanel: () => null }));
vi.mock("@/components/brain/SkillEvidenceTable", () => ({ SkillEvidenceTable: () => null }));
vi.mock("@/components/brain/TaskCenterCard", () => ({ TaskCenterCard: () => null }));
vi.mock("@/components/brain/TeacherRecommendationDecisions", () => ({
  TeacherRecommendationDecisions: ({ canInvitePlacementParent }: { canInvitePlacementParent: boolean }) =>
    canInvitePlacementParent ? <button>Invite</button> : null,
}));
vi.mock("@/components/brain/DistrictBrainReview", () => ({ DistrictBrainReview: () => null }));
vi.mock("@/components/brain-clone/TeamBrainSection", () => ({ TeamBrainSection: () => null }));
vi.mock("@/components/care-team/RoleScopedPlacementSummary", () => ({ RoleScopedPlacementSummary: () => null }));
vi.mock("@/components/adaptive/LessonEvidenceExplainer", () => ({ SessionEvidenceExplainer: () => null }));
vi.mock("@/components/adaptive/ObjectivePinSection", () => ({ ObjectivePinSection: () => null }));
vi.mock("@/components/learner/entry-check/AdultEntryCheckSummary", () => ({ AdultEntryCheckSummary: () => null }));
vi.mock("@/lib/api/adaptive-learning", () => ({
  listAdaptiveDomains: async () => ({ status: "success", data: { domains: [] } }),
}));

const messages = {
  teacher: {
    reads: en.teacher.reads, reports: en.teacher.reports, reportPdf: en.teacher.reportPdf,
    students: en.teacher.students, states: en.teacher.states, quizzes: en.teacher.quizzes,
    assignments: en.teacher.assignments, gradebook: en.teacher.gradebook, mastery: en.teacher.mastery,
  },
  common: { actions: en.common.actions, states: en.common.states, validation: en.common.validation, unsaved: en.common.unsaved },
  states: { data: en.states.data }, brain: { teacher: en.brain.teacher },
  homeworkOversight: en.homeworkOversight, adultWorkspace: en.adultWorkspace,
};
function show(node: ReactNode) {
  return render(<NextIntlClientProvider locale="en" timeZone="UTC" messages={messages}>{node}</NextIntlClientProvider>);
}
const ok = (data: unknown) => ({ status: "success", data });
const outage = { status: "error", error: { code: "SERVICE_UNREACHABLE" } };
const report = { id: "r1", title: "Reading progress", type: "progress", generatedAt: "2026-07-01T12:00:00Z" };
const student = { id: "s1", name: "Jo", initials: "J", masteryPct: null };
const enrollment = { learnerId: "s1", source: "classroom", parentEmail: null };
const assignment = { id: "a1", title: "Review", status: "published", maxPoints: 25 };
const retry = () => screen.findByRole("button", { name: en.common.actions.tryAgain });

beforeEach(() => {
  vi.resetAllMocks();
  api.updateGradeAssignment.mockResolvedValue(ok({}));
  api.listStudentsForTeacher.mockResolvedValue(ok([]));
  api.listTeacherRoster.mockResolvedValue(ok([]));
  api.getTeacherReportKpis.mockResolvedValue(ok([]));
  api.listTeacherReports.mockResolvedValue(ok([]));
});
afterEach(cleanup);

describe("Independent teacher reads", () => {
  it("keeps reports visible while a failed summary retries, and shows a measured zero", async () => {
    api.listTeacherReports.mockResolvedValue(ok([report]));
    api.getTeacherReportKpis.mockResolvedValueOnce(outage).mockResolvedValue(ok([{ label: "On IEP", value: "0" }]));
    show(<Reports />);
    await screen.findByText(report.title);
    expect(screen.queryByText("0")).toBeNull();
    fireEvent.click(await retry());
    await screen.findByText("0");
    expect(api.getTeacherReportKpis).toHaveBeenCalledTimes(2);
    expect(api.listTeacherReports).toHaveBeenCalledTimes(1);
  });

  it("keeps summary figures visible while the report list retries to confirmed empty", async () => {
    api.getTeacherReportKpis.mockResolvedValue(ok([{ label: "Students covered", value: "6" }]));
    api.listTeacherReports.mockResolvedValueOnce(outage).mockResolvedValue(ok([]));
    show(<Reports />);
    await screen.findByText("6");
    expect(screen.queryByText(en.teacher.reports.empty)).toBeNull();
    fireEvent.click(await retry());
    await screen.findByText(en.teacher.reports.empty);
    expect(api.getTeacherReportKpis).toHaveBeenCalledTimes(1);
    expect(api.listTeacherReports).toHaveBeenCalledTimes(2);
  });

  it("shows a denied state without retry for a forbidden summary", async () => {
    api.getTeacherReportKpis.mockResolvedValue({ status: "error", error: { code: "SVC_403" } });
    show(<Reports />);
    await screen.findByText(en.teacher.states.deniedTitle);
    expect(screen.queryByRole("button", { name: en.common.actions.tryAgain })).toBeNull();
  });

  it.each(["listStudentsForTeacher", "listTeacherRoster"] as const)(
    "never suggests adding a learner while %s is unavailable", async (source) => {
      api[source].mockResolvedValueOnce(outage).mockResolvedValue(ok([]));
      show(<Students />);
      expect(screen.queryByText(en.teacher.students.addLearner)).toBeNull();
      const action = await retry();
      expect(screen.queryByText(en.teacher.students.addLearner)).toBeNull();
      expect(screen.queryByText(en.teacher.students.empty)).toBeNull();
      expect(screen.queryByText(/0 learners/)).toBeNull();
      fireEvent.click(action);
      await screen.findByText(en.teacher.students.empty);
      expect(screen.getByText(en.teacher.students.addLearner)).toBeTruthy();
      expect(api[source]).toHaveBeenCalledTimes(2);
      expect(api[source === "listTeacherRoster" ? "listStudentsForTeacher" : "listTeacherRoster"]).toHaveBeenCalledTimes(1);
    },
  );

  it("retains students and recovers their enrollment independently", async () => {
    api.listStudentsForTeacher.mockResolvedValue(ok([student]));
    api.listTeacherRoster.mockRejectedValueOnce(new Error("offline")).mockResolvedValue(ok([enrollment]));
    show(<Students />);
    await screen.findByText(student.name);
    expect(screen.queryByText(en.teacher.students.sources.classroom)).toBeNull();
    fireEvent.click(await retry());
    await screen.findByText(en.teacher.students.sources.classroom);
    expect(api.listStudentsForTeacher).toHaveBeenCalledTimes(1);
  });

  it("keeps adaptive invitations closed until enrollment is confirmed", async () => {
    api.listTeacherRoster.mockResolvedValueOnce(outage).mockResolvedValue(ok([enrollment]));
    show(<Adaptive />);
    const action = await retry();
    expect(screen.queryByText("Invite")).toBeNull();
    fireEvent.click(action);
    await screen.findByText("Invite");
    expect(api.listTeacherRoster).toHaveBeenCalledTimes(2);
  });
});

describe("Teacher counts", () => {
  it("distinguishes an unknown graded count from a measured zero", async () => {
    api.listGradeCategories.mockResolvedValue(ok([]));
    api.getPointsGradebook.mockResolvedValue(ok({ learners: [], categories: [] }));
    api.getGradePolicy.mockResolvedValue(ok({ weightMode: "relative" }));
    api.listGradeAssignments.mockResolvedValue(ok([assignment, { ...assignment, id: "a2", scoredCount: 0 }]));
    show(<Assignments />);
    await screen.findByText(/Graded.*Unavailable/);
    expect(screen.getAllByText(/0 graded/)).toHaveLength(1);
  });

  it("does not bypass the max-points acknowledgment when the score count is unknown", () => {
    show(<AssignmentEditModal assignment={assignment} categories={[]} onClose={vi.fn()} onSaved={vi.fn()} />);
    const field = screen.getByLabelText(en.teacher.assignments.maxPoints);
    fireEvent.change(field, { target: { value: "50" } });
    fireEvent.keyDown(field, { key: "Enter", ctrlKey: true });
    expect(api.updateGradeAssignment).not.toHaveBeenCalled();
    expect(screen.getByTestId("max-points-warning").textContent).toContain(en.states.data.unavailable);
    fireEvent.click(screen.getByRole("checkbox"));
    expect(screen.getByRole("button", { name: en.common.actions.save }).hasAttribute("disabled")).toBe(false);
  });

  it("preserves the known side of an incomplete quiz count and genuine zeros", async () => {
    api.listQuizzes.mockResolvedValue(ok([
      { id: "q1", title: "A", status: "draft", submissionCount: 3 },
      { id: "q2", title: "B", status: "draft", questionCount: 8, submissionCount: null },
      { id: "q3", title: "C", status: "draft", questionCount: 0, submissionCount: 0 },
    ]));
    show(<Quizzes />);
    await screen.findByText(/Questions.*Unavailable.*Submissions.*3/);
    expect(screen.getByText(/Questions.*8.*Submissions.*Unavailable/)).toBeTruthy();
    expect(screen.getByText("0 questions · 0 submissions")).toBeTruthy();
    fireEvent.click(screen.getAllByTestId("teacher-quiz-row-menu")[0]);
    fireEvent.click(screen.getByRole("menuitem", { name: en.teacher.quizzes.publish }));
    expect(api.updateQuiz).not.toHaveBeenCalled();
    expect(toast).toHaveBeenCalledWith(expect.stringContaining(en.states.data.unavailable), { tone: "error" });
    await waitFor(() => expect(api.listQuizzes).toHaveBeenCalledTimes(2));
  });

  it("keeps measured mastery and distinguishes a missing observation count from zero", async () => {
    const row = { name: "Jo", avgMastery: 50, masteryStatus: "measured", subjectAvgs: {}, entries: [] };
    api.getTeacherGradebook.mockResolvedValue(ok({
      subjects: ["Reading"], learners: [
        { ...row, learnerId: "s1" },
        { ...row, learnerId: "s2", observationCount: 0 },
        { ...row, learnerId: "s3", observationCount: 9 },
      ],
    }));
    show(<Gradebook />);
    await screen.findByText(/Observations.*Unavailable/);
    expect(screen.getByText("0 observations")).toBeTruthy();
    expect(screen.getByText("9 observations")).toBeTruthy();
    expect(screen.getAllByText("50%").length).toBeGreaterThanOrEqual(3);
  });

  it("retries the paraprofessional read-only learner list after a failure and renders rows", async () => {
    api.listStudentsForTeacher.mockResolvedValueOnce(outage).mockResolvedValue(ok([student]));
    show(<ParaprofessionalStudentsList />);
    await screen.findByText(en.teacher.students.errorTitle);
    expect(screen.queryByText(en.teacher.students.empty)).toBeNull();
    fireEvent.click(await retry());
    await screen.findByText(student.name);
    expect(api.listStudentsForTeacher).toHaveBeenCalledTimes(2);
  });

  it("shows a denied state without retry when the paraprofessional learner list is forbidden", async () => {
    api.listStudentsForTeacher.mockResolvedValue({ status: "error", error: { code: "SVC_403" } });
    show(<ParaprofessionalStudentsList />);
    await screen.findByText(en.teacher.states.deniedTitle);
    expect(screen.queryByRole("button", { name: en.common.actions.tryAgain })).toBeNull();
  });
});
