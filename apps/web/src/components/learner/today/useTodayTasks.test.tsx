// @vitest-environment jsdom
import * as React from "react";
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useTodayTasks } from "@/hooks/useTodayTasks";
import { fetchTodayPlan, startPlanItem } from "@/lib/api/adaptive-plan";
import { getLearnerMission } from "@/lib/api/learner-home";
import { getBaselineReadiness } from "@/lib/api";
import { TodayTasks } from "../stage/TodayTasks";
import { todayFixture } from "../stage/today.fixture";
import { FIXTURE_TWO_SAME_TUTOR_TASKS } from "@aivo/tutor-surface-protocol";
import { studioTodayHref } from "@/lib/studio-slices/todayLaunch";

vi.mock("@/lib/api/adaptive-plan", () => ({ fetchTodayPlan: vi.fn(), startPlanItem: vi.fn(), choosePlanOption: vi.fn() }));
vi.mock("@/lib/api/learner-home", () => ({ getLearnerMission: vi.fn() }));
vi.mock("@/lib/api", () => ({ getBaselineReadiness: vi.fn() }));
vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key, useLocale: () => "en" }));
vi.mock("@/components/learner/ReadAloudButton", () => ({ ReadAloudButton: ({ label }: { label: string }) => <button>{label}</button> }));
const scope = { accountId: "account", tenantId: "tenant", learnerId: "learner" };
const labels = { lesson: "Lesson", browse: "Browse", discovery: "Discovery task" };
const plan = { state: "live", data: { planId: todayFixture.planId, todayTasks: todayFixture, items: [] } } as unknown as Awaited<ReturnType<typeof fetchTodayPlan>>;
beforeEach(() => {
  vi.setSystemTime(new Date(todayFixture.asOf));
  vi.mocked(fetchTodayPlan).mockResolvedValue(plan);
  vi.mocked(startPlanItem).mockResolvedValue({ ok: true } as Awaited<ReturnType<typeof startPlanItem>>);
  vi.mocked(getLearnerMission).mockResolvedValue({ status: "error", error: { code: "UNAVAILABLE", message: "Not available" } } as Awaited<ReturnType<typeof getLearnerMission>>);
  vi.mocked(getBaselineReadiness).mockResolvedValue({ status: "success", data: { canStart: false } } as Awaited<ReturnType<typeof getBaselineReadiness>>);
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.clearAllMocks(); });

it("starts only the selected V2 occurrence for two tasks with the same tutor", async () => {
  const source = FIXTURE_TWO_SAME_TUTOR_TASKS;
  const { sessionId: _session, completionId: _completion, ...second } = source.additional[0]!;
  const selected = { ...second, target: { kind: "targeted" as const, tutorId: "nova", graphSkillId: second.graphSkillId! }, state: "ready" as const };
  const fixture = { ...source, additional: [selected] };
  vi.setSystemTime(new Date(fixture.asOf));
  vi.mocked(fetchTodayPlan).mockResolvedValue({ ...plan, data: { ...plan.data!, planId: fixture.planId!, todayTasksV2: fixture } });
  const receipt = { id: "op", kind: "plan.item.start", actor: "learner", at: fixture.asOf, occurrenceId: selected.occurrenceId };
  vi.mocked(startPlanItem).mockResolvedValue({ ok: true, receipt, data: { receipt } });
  const navigate = vi.fn();
  const { result } = renderHook(() => useTodayTasks(scope, labels, navigate));
  await waitFor(() => expect(result.current.vm?.planId).toBe(fixture.planId));
  const task = result.current.vm!.additional.find((entry) => entry.id === selected.id)!;
  act(() => { result.current.activate(task); result.current.activate(task); });
  await waitFor(() => expect(navigate).toHaveBeenCalledTimes(1));
  expect(startPlanItem).toHaveBeenCalledTimes(1);
  expect(startPlanItem).toHaveBeenCalledWith(fixture.planId, selected.id, expect.any(String), selected.occurrenceId);
  const url = new URL(navigate.mock.calls[0]![0], "https://aivo.local");
  expect(url.searchParams.get("taskOccurrenceId")).toBe(selected.occurrenceId);
  expect(url.searchParams.get("objectiveId")).toBe(selected.objectiveId);
  expect(url.searchParams.get("commandId")).toBe(vi.mocked(startPlanItem).mock.calls[0]![2]);
});

it("launches only a fixture carrying the requested Studio marker", async () => {
  const source = FIXTURE_TWO_SAME_TUTOR_TASKS;
  const task = source.primary!;
  const marked = { ...source, primary: { ...task, target: { ...task.target, lessonStudio: { taskOccurrenceId: "studio-occurrence-fixture" } } } };
  vi.setSystemTime(new Date(marked.asOf));
  vi.mocked(fetchTodayPlan).mockResolvedValue({ ...plan, data: { ...plan.data!, planId: marked.planId!, todayTasksV2: marked } });
  const receipt = { id: "op", kind: "plan.item.start" as const, actor: "learner" as const, at: marked.asOf, occurrenceId: task.occurrenceId };
  vi.mocked(startPlanItem).mockResolvedValue({ ok: true, receipt, data: { receipt } });
  const navigate = vi.fn();
  const { result } = renderHook(() => useTodayTasks(scope, labels, (href, target) => navigate(studioTodayHref(href, target))));
  await waitFor(() => expect(result.current.vm?.primary?.id).toBe(task.id));
  act(() => { result.current.activate(result.current.vm!.primary!); });
  await waitFor(() => expect(navigate).toHaveBeenCalledTimes(1));
  expect(navigate.mock.calls[0]![0]).toBe("/learner/studio/studio-occurrence-fixture");

  const unmarkedNavigate = vi.fn();
  const unmarked = { ...marked, primary: task };
  vi.mocked(fetchTodayPlan).mockResolvedValue({ ...plan, data: { ...plan.data!, planId: unmarked.planId!, todayTasksV2: unmarked } });
  const second = renderHook(() => useTodayTasks(scope, labels, (href, target) => unmarkedNavigate(studioTodayHref(href, target))));
  await waitFor(() => expect(second.result.current.vm?.primary?.id).toBe(task.id));
  act(() => { second.result.current.activate(second.result.current.vm!.primary!); });
  await waitFor(() => expect(unmarkedNavigate).toHaveBeenCalledTimes(1));
  expect(unmarkedNavigate.mock.calls[0]![0]).toMatch(/^\/learner\/stage\//);
});

describe("mounted autonomous Today", () => {
  it("uses the readiness server timestamp when Discovery is the only live source", async () => {
    vi.setSystemTime(new Date(Date.parse(todayFixture.asOf) + 60_000));
    vi.mocked(fetchTodayPlan).mockResolvedValue({ state: "unavailable", data: null, reason: "network" });
    vi.mocked(getBaselineReadiness).mockResolvedValue({ status: "success", data: { evaluatedAt: todayFixture.asOf, canStart: true, learnerDiscovery: { state: "not_started" } } } as Awaited<ReturnType<typeof getBaselineReadiness>>);
    const { result } = renderHook(() => useTodayTasks(scope, labels, vi.fn()));
    await waitFor(() => expect(result.current.vm?.primary?.target.kind).toBe("discovery"));
    expect(result.current.vm?.asOf).toBe(todayFixture.asOf);
  });
  it("lets a newly blocking Discovery rule replace a previously focused lesson", async () => {
    const { result } = renderHook(() => useTodayTasks(scope, labels, vi.fn()));
    await waitFor(() => expect(result.current.vm?.primary?.id).toBe(todayFixture.primary?.id));
    act(() => result.current.selectTask(todayFixture.primary!.id));
    vi.mocked(getBaselineReadiness).mockResolvedValue({ status: "success", data: { canStart: true, learnerDiscovery: { state: "not_started" } } } as Awaited<ReturnType<typeof getBaselineReadiness>>);
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.vm?.primary?.target.kind).toBe("discovery"));
  });
  it("puts authoritative Discovery before a live plan and launches without plan bookkeeping", async () => {
    vi.mocked(getBaselineReadiness).mockResolvedValue({ status: "success", data: { canStart: true, learnerDiscovery: { state: "not_started" } } } as Awaited<ReturnType<typeof getBaselineReadiness>>);
    const navigate = vi.fn();
    function Harness() {
      const today = useTodayTasks(scope, labels, navigate);
      return <TodayTasks vm={today.vm} onActivate={today.activate} onRefresh={today.reload} onChoose={today.choose} choices={today.choices} onRetrySync={today.retrySync} />;
    }
    render(<Harness />);
    await waitFor(() => expect(screen.getByTestId("today-start-discovery")).toBeTruthy());
    await act(async () => fireEvent.click(screen.getByTestId("today-start-discovery")));
    expect(navigate.mock.calls[0][0]).toBe("/learner/baseline");
    expect(startPlanItem).not.toHaveBeenCalled();
  });
  it("does not upgrade a cached hint when readiness is unavailable", async () => {
    vi.mocked(fetchTodayPlan).mockResolvedValue({ state: "unavailable", data: null, reason: "network" });
    vi.mocked(getBaselineReadiness).mockRejectedValue(new Error("offline"));
    const navigate = vi.fn();
    const cache = { read: vi.fn(async () => ({ ...todayFixture, availability: "cached" as const })), write: vi.fn() };
    const { result } = renderHook(() => useTodayTasks(scope, labels, navigate, cache));
    await waitFor(() => expect(result.current.vm?.availability).toBe("cached"));
    act(() => { result.current.activate(todayFixture.primary!); });
    expect(navigate).not.toHaveBeenCalled();
  });
  it("preserves permission refusal instead of falling back to cached work", async () => {
    vi.mocked(fetchTodayPlan).mockResolvedValue({ state: "unavailable", data: null, reason: "not-authorized" });
    const { result } = renderHook(() => useTodayTasks(scope, labels, vi.fn()));
    await waitFor(() => expect(result.current.failure).toBe("permission"));
    expect(result.current.vm).toBeNull();
  });
  it("shows measured refresh status at 400ms and offers recovery at the typed deadline", async () => {
    vi.useRealTimers();
    vi.useFakeTimers();
    vi.setSystemTime(new Date(todayFixture.asOf));
    vi.mocked(fetchTodayPlan).mockImplementation(() => new Promise(() => undefined));
    const { result } = renderHook(() => useTodayTasks(scope, labels, vi.fn()));
    await act(async () => { await vi.advanceTimersByTimeAsync(399); });
    expect(result.current.refreshVisible).toBe(false);
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    expect(result.current.refreshVisible).toBe(true);
    await act(async () => { await vi.advanceTimersByTimeAsync(15_000); });
    expect(result.current.failure).toBe("timeout");
    expect(result.current.refreshVisible).toBe(false);
  });
  it("refetches locally and preserves the actual recovery button focus", async () => {
    vi.mocked(fetchTodayPlan).mockResolvedValueOnce({ state: "unavailable", data: null, reason: "network" }).mockResolvedValue(plan);
    function Harness() {
      const today = useTodayTasks(scope, labels, vi.fn());
      return <TodayTasks vm={today.vm} onActivate={today.activate} onRefresh={today.reload} onChoose={today.choose} choices={today.choices} onRetrySync={today.retrySync} failure={today.failure} loading={today.pending && !today.vm} pending={today.refreshVisible} />;
    }
    render(<Harness />);
    await waitFor(() => expect(screen.getAllByText("unavailable").length).toBeGreaterThan(0));
    const retry = screen.getByRole("button", { name: "retry" });
    retry.focus();
    await act(async () => fireEvent.click(retry));
    await waitFor(() => expect(fetchTodayPlan).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getByTestId("today-start-resume-nova")).toBe(retry));
    expect(document.activeElement).toBe(retry);
  });
});
