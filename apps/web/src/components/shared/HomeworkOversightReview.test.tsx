// @vitest-environment jsdom
import * as React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { HomeworkReviewButton, TeacherHomeworkReviews } from "./HomeworkOversightReview";
import { listHomework } from "@/lib/api";
import { getHomeworkOversight, setHomeworkTeacherSharing } from "@/lib/api/homework-oversight";
import es from "../../../messages/es.json";
import fr from "../../../messages/fr.json";

vi.mock("@/lib/api", () => ({ getHomeworkArtifact: vi.fn(), listHomework: vi.fn() }));
vi.mock("@/lib/api/homework-oversight", async (importActual) => ({
  ...await importActual<typeof import("@/lib/api/homework-oversight")>(),
  getHomeworkOversight: vi.fn(), setHomeworkTeacherSharing: vi.fn(),
}));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

function localized(ui: React.ReactNode, locale: "es" | "fr" = "es") {
  const { homeworkOversight } = locale === "es" ? es : fr;
  return render(<NextIntlClientProvider locale={locale} timeZone="UTC" messages={{ homeworkOversight }}>{ui}</NextIntlClientProvider>);
}

it("opens a parent's review in place, shows delivered help and confirms persisted sharing after a reread", async () => {
  const row = { assignmentId: "w1", createdAt: "2026-11-27T13:00:00Z", sharedWithTeachers: false, hasPhoto: false, problems: ["Ordena los bloques."], sessions: [{ id: "s1", startedAt: "2026-11-27T13:05:00Z", hints: [{ item: "1", text: "Empieza con un bloque." }], solutionReveals: 1 }], balance: { state: "limited" as const, remainingSeconds: 90 } };
  vi.mocked(getHomeworkOversight).mockResolvedValueOnce({ status: "success", data: row })
    .mockResolvedValue({ status: "success", data: { ...row, sharedWithTeachers: true } });
  vi.mocked(setHomeworkTeacherSharing).mockResolvedValue({ status: "success", data: { assignmentId: "w1", sharedWithTeachers: true } });
  localized(<HomeworkReviewButton assignmentId="w1" />);
  fireEvent.click(screen.getByRole("button", { name: "Revisar tarea" }));
  expect(await screen.findByText("Ordena los bloques.")).toBeTruthy();
  expect(screen.getByText(/Empieza con un bloque/)).toBeTruthy();
  expect(screen.getByText("Se mostró una solución.")).toBeTruthy();
  expect(screen.getByTestId("homework-minute-balance").textContent).toBe("Minutos disponibles este mes · 1,5");
  fireEvent.click(screen.getByRole("button", { name: /Compartir esta tarea/ }));
  expect(await screen.findByRole("button", { name: /Dejar de compartir/ })).toBeTruthy();
  expect(setHomeworkTeacherSharing).toHaveBeenCalledWith("w1", true);
});

it("keeps a failed read distinct from empty homework and supports retry", async () => {
  vi.mocked(getHomeworkOversight).mockResolvedValue({ status: "error", error: { code: "SVC_503", message: "down" } });
  localized(<HomeworkReviewButton assignmentId="w2" />);
  fireEvent.click(screen.getByRole("button", { name: "Revisar tarea" }));
  expect(await screen.findByRole("alert")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
  expect(getHomeworkOversight).toHaveBeenCalledTimes(2);
});

it.each([
  ["es", "Revisar tarea", "Minutos disponibles este mes · Sin límite"],
  ["fr", "Consulter les devoirs", "Minutes d’aide aux devoirs restantes ce mois-ci · Illimité"],
] as const)("renders the unlimited allowance in %s", async (locale, title, expected) => {
  vi.mocked(getHomeworkOversight).mockResolvedValue({ status: "success", data: {
    assignmentId: "w3", createdAt: "2026-11-27T13:00:00Z", sharedWithTeachers: false,
    hasPhoto: false, problems: [], sessions: [], balance: { state: "unlimited", remainingSeconds: null },
  } });
  localized(<HomeworkReviewButton assignmentId="w3" />, locale);
  fireEvent.click(screen.getByRole("button", { name: title }));
  expect((await screen.findByTestId("homework-minute-balance")).textContent).toBe(expected);
});

it("keeps the linked teacher's review read-only even if the payload includes a balance", async () => {
  vi.mocked(listHomework).mockResolvedValue({ status: "success", data: [
    { id: "w4", subject: "Math", createdAt: "2026-11-27T13:00:00Z" },
  ] as NonNullable<Awaited<ReturnType<typeof listHomework>>["data"]> });
  vi.mocked(getHomeworkOversight).mockResolvedValue({ status: "success", data: {
    assignmentId: "w4", createdAt: "2026-11-27T13:00:00Z", sharedWithTeachers: true,
    hasPhoto: false, problems: ["Ordena los bloques."], sessions: [],
    balance: { state: "limited", remainingSeconds: 120 },
  } });
  localized(<TeacherHomeworkReviews learnerId="learner" />);
  fireEvent.click(await screen.findByRole("button", { name: "Revisar tarea" }));
  expect(await screen.findByText("Ordena los bloques.")).toBeTruthy();
  expect(screen.queryByTestId("homework-minute-balance")).toBeNull();
  expect(screen.queryByRole("button", { name: /Dejar de compartir/ })).toBeNull();
});
