import type { Result } from "../contracts/types";
import { viaService, viaServiceWrite } from "./wire/transport";

export interface HomeworkOversight {
  assignmentId: string;
  createdAt: string;
  hasPhoto: boolean;
  sharedWithTeachers: boolean;
  problems: string[];
  sessions: {
    id: string;
    startedAt: string;
    hints: { text: string; item: string | null }[];
    solutionReveals: number;
  }[];
  balance: { state: "limited" | "unlimited" | "unavailable"; remainingSeconds: number | null } | null;
}

export function getHomeworkOversight(assignmentId: string): Promise<Result<HomeworkOversight>> {
  return viaService<HomeworkOversight, HomeworkOversight>(
    "tutor", `/api/tutors/homework/${encodeURIComponent(assignmentId)}/oversight`, (body) => body,
    async () => ({ status: "error", error: { code: "TUTOR_SERVICE_UNCONFIGURED", message: "Homework review is unavailable.", ref: "AIVO-TUTOR-503" } }),
  );
}

export function setHomeworkTeacherSharing(assignmentId: string, shared: boolean) {
  type Change = { assignmentId: string; sharedWithTeachers: boolean };
  return viaServiceWrite<Change, Change>(
    "tutor", `/api/tutors/homework/${encodeURIComponent(assignmentId)}/teacher-sharing`,
    { method: "PATCH", body: { shared } }, (body) => body,
    async () => ({ status: "error", error: { code: "TUTOR_SERVICE_UNCONFIGURED", message: "Sharing could not be saved.", ref: "AIVO-TUTOR-503" } }),
  );
}

export function homeworkReviewLabels(locale: string) {
  return locale.split("-")[0] === "es"
    ? { title: "Revisar tarea", sharedHomework: "Tareas compartidas", noSharedHomework: "La familia aún no ha compartido ninguna tarea.", share: "Compartir esta tarea y sus pistas con los docentes vinculados", revoke: "Dejar de compartir esta tarea con los docentes", shareFailed: "No se pudo guardar el permiso.", uploaded: "Fecha de la tarea", problems: "Enunciado", photo: "Foto de la tarea", help: "Ayuda recibida", noHints: "No se dieron pistas.", noSessions: "Todavía no hay sesiones.", noProblems: "No hay texto disponible.", shown: "Se mostró una solución.", withheld: "No se mostró ninguna solución.", minutes: "Minutos disponibles este mes", unlimited: "Sin límite", unavailable: "Sin acceso actual", failure: "No se pudo cargar la tarea.", denied: "Esta tarea no se ha compartido contigo.", retry: "Reintentar", loading: "Cargando tarea…", imageError: "No se pudo cargar la foto." }
    : { title: "Review homework", sharedHomework: "Shared homework", noSharedHomework: "The family has not shared any homework yet.", share: "Share this worksheet and its hints with linked teachers", revoke: "Stop sharing this worksheet with teachers", shareFailed: "The sharing change could not be saved.", uploaded: "Assignment date", problems: "Problem", photo: "Homework photo", help: "Help given", noHints: "No hints were given.", noSessions: "No sessions yet.", noProblems: "No problem text is available.", shown: "A solution was shown.", withheld: "No solution was shown.", minutes: "Homework Helper minutes left this month", unlimited: "Unlimited", unavailable: "No current access", failure: "Homework could not be loaded.", denied: "This homework has not been shared with you.", retry: "Try again", loading: "Loading homework…", imageError: "The photo could not be loaded." };
}

export function homeworkBalanceLabel(balance: NonNullable<HomeworkOversight["balance"]>, locale: string) {
  const labels = homeworkReviewLabels(locale);
  if (balance.state === "unlimited") return labels.unlimited;
  if (balance.state === "unavailable" || balance.remainingSeconds === null) return labels.unavailable;
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(balance.remainingSeconds / 60);
}

export function homeworkPhotoUri(photo: { mimeType: string; contentBase64: string | null } | undefined) {
  return photo?.contentBase64 && /^image\/(jpeg|png|webp|gif)$/i.test(photo.mimeType)
    ? `data:${photo.mimeType};base64,${photo.contentBase64}` : null;
}
