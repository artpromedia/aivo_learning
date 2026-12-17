// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { loadCatalog } from "@/i18n/catalog";
import { EducatorChoiceProvider } from "@/components/teacher/EducatorChoice";
import Sessions from "../page";
import type { Session } from "@/lib/contracts/types";
import en from "../../../../../messages/en.json";
import ar from "../../../../../messages/ar.json";

const io = vi.hoisted(() => ({
  read: vi.fn(), notes: vi.fn(), save: vi.fn(), unavailable: false, query: "",
}));
vi.mock("@/lib/api", () => ({
  listTherapySessions: io.read, listSessionNotes: io.notes, saveSessionNote: io.save,
}));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(io.query) }));
vi.mock("@/components/primitives/Toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/components/therapist/TherapistScope", () => ({
  useTherapistExactRouteOverride: () => ({ unpinned: false }),
  useRequestedTherapistLearner: () => ({
    scope: { status: "ready", learners: [{ learnerId: "scoped" }], nameFor: () => null },
    selectionLoading: false, unavailable: io.unavailable,
  }),
}));
vi.mock("@/components/therapist/TherapistContextSwitcher", () => ({
  TherapistNameError: () => null, TherapistContextSwitcher: () => null,
}));
vi.mock("@/components/parent/views/GentleLessonShellSummaries", () => ({
  GentleLessonShellSummariesSection: () => null,
}));
vi.mock("@/components/brain/GentleSessionRollup", () => ({ GentleSessionRollup: () => null }));

const past: Session = {
  id: "earlier", learnerId: "scoped", title: "OT", kind: "therapy", focus: "Writing",
  startsAt: "2025-03-04T03:30:00.000Z", endsAt: null,
};
const future: Session = {
  ...past, id: "later", title: "PT", startsAt: "2099-01-12T20:00:00.000Z", endsAt: "2099-01-12T20:25:00.000Z",
};

beforeEach(() => {
  vi.resetAllMocks();
  io.query = "learner=scoped";
  io.unavailable = false;
  io.read.mockResolvedValue({ status: "success", data: [past, future, { ...past, learnerId: "other", title: "Unrelated" }] });
  io.notes.mockResolvedValue({ status: "success", data: [] });
  io.save.mockResolvedValue({ status: "success", data: { note: { id: "saved" } } });
});
afterEach(cleanup);

async function show(enabled: boolean, locale: "en" | "ar" = "en") {
  const messages = await loadCatalog(locale);
  const errors = vi.fn();
  render(
    <NextIntlClientProvider locale={locale} messages={messages} timeZone="America/Chicago" onError={errors}>
      <EducatorChoiceProvider enabled={enabled}><Sessions /></EducatorChoiceProvider>
    </NextIntlClientProvider>,
  );
  return errors;
}

it.each([false, true])("keeps the scoped read and draft or final note action with educator=%s", async enabled => {
  const errors = await show(enabled);
  await screen.findByText("OT");
  expect(screen.getByText("PT")).toBeTruthy();
  expect(screen.queryByText("Unrelated")).toBeNull();
  expect(io.read).toHaveBeenCalledOnce();
  if (enabled) {
    const table = screen.getByRole("table", { name: en.therapist.sessions.title });
    expect(within(table).getAllByRole("rowheader")).toHaveLength(2);
    const start = table.querySelector(`time[datetime="${past.startsAt}"]`)!;
    expect(start.textContent).toMatch(/Mar 3, 2025/);
    expect(start.textContent).toContain("CST");
    expect(table.querySelectorAll("time")).toHaveLength(3);
    expect(table.textContent).not.toContain(en.therapist.sessions.done);
  } else {
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.getByText(en.therapist.sessions.done)).toBeTruthy();
  }
  for (const [row, label, state] of [[future, "Prep", "draft"], [past, "Note", "final"]] as const) {
    fireEvent.click(screen.getByRole("button", { name: label }));
    const dialog = await screen.findByRole("dialog");
    expect(io.notes).toHaveBeenLastCalledWith({ learnerId: row.learnerId, sessionId: row.id });
    if (enabled) {
      expect(dialog.querySelector("time")?.dateTime).toBe(row.startsAt);
      expect(within(dialog).getByLabelText(en.therapist.sessions.note)).toBeTruthy();
    }
    fireEvent.change(within(dialog).getByRole("textbox"), { target: { value: "Observation" } });
    fireEvent.click(within(dialog).getByRole("button", { name: en.common.actions.save }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(io.save).toHaveBeenLastCalledWith(expect.objectContaining({
      learnerId: row.learnerId, sessionId: row.id, state, body: "Observation",
    }));
  }
  expect(errors).not.toHaveBeenCalled();
});

it("shows the Arabic date in the selected time zone and leaves an unknown end open", async () => {
  io.query += "&session=earlier";
  const errors = await show(true, "ar");
  await screen.findByText("OT");
  const table = screen.getByRole("table", { name: ar.therapist.sessions.title });
  expect(table.querySelectorAll("time")).toHaveLength(1);
  const localYear = new Intl.DateTimeFormat("ar", { year: "numeric" }).format(new Date(past.startsAt));
  expect(table.querySelector("time")?.textContent).toContain(localYear);
  expect(screen.queryByText("PT")).toBeNull();
  expect(errors).not.toHaveBeenCalled();
});

it.each([false, true])("does not read sessions for an unavailable requested learner with educator=%s", async enabled => {
  io.unavailable = true;
  await show(enabled);
  expect(screen.getByText(en.common.states.notFoundTitle)).toBeTruthy();
  expect(io.read).not.toHaveBeenCalled();
  expect(screen.queryByRole("table")).toBeNull();
});
