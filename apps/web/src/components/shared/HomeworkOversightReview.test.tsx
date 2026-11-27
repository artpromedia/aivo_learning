// @vitest-environment jsdom
import * as React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { HomeworkReviewButton } from "./HomeworkOversightReview";
import { getHomeworkOversight, setHomeworkTeacherSharing } from "@/lib/api/homework-oversight";

vi.mock("next-intl", () => ({ useLocale: () => "es" }));
vi.mock("@/lib/api", () => ({ getHomeworkArtifact: vi.fn(), listHomework: vi.fn() }));
vi.mock("@/lib/api/homework-oversight", async (importActual) => ({
  ...await importActual<typeof import("@/lib/api/homework-oversight")>(),
  getHomeworkOversight: vi.fn(), setHomeworkTeacherSharing: vi.fn(),
}));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it("opens a parent's review in place, shows delivered help and confirms persisted sharing after a reread", async () => {
  const row = { assignmentId: "w1", createdAt: "2026-11-27T13:00:00Z", sharedWithTeachers: false, hasPhoto: false, problems: ["Ordena los bloques."], sessions: [{ id: "s1", startedAt: "2026-11-27T13:05:00Z", hints: [{ item: "1", text: "Empieza con un bloque." }], solutionReveals: 1 }], balance: { state: "limited" as const, remainingSeconds: 90 } };
  vi.mocked(getHomeworkOversight).mockResolvedValueOnce({ status: "success", data: row })
    .mockResolvedValue({ status: "success", data: { ...row, sharedWithTeachers: true } });
  vi.mocked(setHomeworkTeacherSharing).mockResolvedValue({ status: "success", data: { assignmentId: "w1", sharedWithTeachers: true } });
  render(<HomeworkReviewButton assignmentId="w1" />);
  fireEvent.click(screen.getByRole("button", { name: "Revisar tarea" }));
  expect(await screen.findByText("Ordena los bloques.")).toBeTruthy();
  expect(screen.getByText(/Empieza con un bloque/)).toBeTruthy();
  expect(screen.getByText("Se mostró una solución.")).toBeTruthy();
  expect(screen.getByText(/Minutos disponibles.*1,5/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /Compartir esta tarea/ }));
  expect(await screen.findByRole("button", { name: /Dejar de compartir/ })).toBeTruthy();
  expect(setHomeworkTeacherSharing).toHaveBeenCalledWith("w1", true);
});

it("keeps a failed read distinct from empty homework and supports retry", async () => {
  vi.mocked(getHomeworkOversight).mockResolvedValue({ status: "error", error: { code: "SVC_503", message: "down" } });
  render(<HomeworkReviewButton assignmentId="w2" />);
  fireEvent.click(screen.getByRole("button", { name: "Revisar tarea" }));
  expect(await screen.findByRole("alert")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
  expect(getHomeworkOversight).toHaveBeenCalledTimes(2);
});
