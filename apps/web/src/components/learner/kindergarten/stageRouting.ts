/**
 * Which stage-page entries ask the K switch (contract K2 "Stage mounting").
 *
 * Only a plain lesson launch may become a kindergarten stage. Every entry
 * that names something the lesson shell owns stays on the lesson shell:
 * homework mode, a deep-linked holiday item / homework intake / teacher
 * assignment, and an exact `?resume=` of a saved lesson-shell session (the
 * learner-home mission CTA resumes THAT session; the K stage would drop it).
 *
 * Kept free of "use client" so the server stage page can call it.
 */
export interface StageEntry {
  mode?: string;
  holidayItem?: string;
  intakeId?: string;
  assignmentId?: string;
  resumeSessionId?: string;
}

export function isPlainLessonEntry(entry: StageEntry): boolean {
  return (
    entry.mode !== "homework" &&
    !entry.holidayItem &&
    !entry.intakeId &&
    !entry.assignmentId &&
    !entry.resumeSessionId
  );
}
