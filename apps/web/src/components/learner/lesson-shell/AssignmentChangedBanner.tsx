"use client";

/**
 * D05 409 entry resolutions — assignment_changed carries `currentVersion`;
 * the banner restarts the deep link on that version (the server stays the
 * authority, the client never guesses). assignment_withdrawn explains the
 * teacher removed it and offers a way home.
 */
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";

export interface AssignmentEntryError {
  code: string;
  currentVersion?: number;
}

/** Extract the D05 entry error from a prepare failure's error details. */
export function assignmentEntryError(details: unknown): AssignmentEntryError | null {
  const d = details as { code?: string; error?: { code?: string; currentVersion?: number }; currentVersion?: number } | null;
  const code = d?.code ?? d?.error?.code;
  const currentVersion =
    typeof d?.currentVersion === "number" ? d.currentVersion
    : typeof d?.error?.currentVersion === "number" ? d.error.currentVersion
    : undefined;
  if (code === "assignment_changed" || code === "assignment_withdrawn") {
    return { code, currentVersion };
  }
  return null;
}

export function AssignmentChangedBanner({
  error,
  tutorSlug,
  assignmentId,
}: {
  error: AssignmentEntryError;
  tutorSlug: string;
  assignmentId: string | null;
}) {
  const t = useTranslations("learner.lesson");
  const router = useRouter();
  const restart = () => {
    if (!assignmentId || error.code !== "assignment_changed" || error.currentVersion == null) return;
    const q = new URLSearchParams({
      mode: "homework",
      assignmentId,
      assignmentVersion: String(error.currentVersion),
    });
    router.push(`/learner/stage/${encodeURIComponent(tutorSlug)}?${q}`);
  };
  return (
    <div
      role="alert"
      data-testid="assignment-changed-banner"
      className="rounded-[14px] border-2 border-amber-300 bg-amber-50 px-4 py-3"
    >
      <p className="text-[14px] font-extrabold text-amber-900">
        {error.code === "assignment_withdrawn" ? t("entryWithdrawnTitle") : t("entryChangedTitle")}
      </p>
      <p className="mt-1 text-[13px] font-bold text-amber-800">
        {error.code === "assignment_withdrawn" ? t("entryWithdrawnBody") : t("entryChangedBody")}
      </p>
      {error.code === "assignment_changed" && error.currentVersion != null && assignmentId ? (
        <button
          type="button"
          onClick={restart}
          data-testid="assignment-changed-restart"
          className="mt-2 rounded-full bg-amber-600 px-4 py-2 text-[13px] font-extrabold text-white hover:bg-amber-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2"
        >
          {t("entryChangedRestart")}
        </button>
      ) : null}
    </div>
  );
}
