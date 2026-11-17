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
