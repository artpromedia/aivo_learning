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

export function homeworkBalanceLabel(
  balance: NonNullable<HomeworkOversight["balance"]>,
  locale: string,
  translate: (key: "unlimited" | "unavailable") => string,
): string {
  if (balance.state === "unlimited") return translate("unlimited");
  if (balance.state === "unavailable" || balance.remainingSeconds === null) return translate("unavailable");
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(balance.remainingSeconds / 60);
}

export function homeworkPhotoUri(photo: { mimeType: string; contentBase64: string | null } | undefined) {
  return photo?.contentBase64 && /^image\/(jpeg|png|webp|gif)$/i.test(photo.mimeType)
    ? `data:${photo.mimeType};base64,${photo.contentBase64}` : null;
}
