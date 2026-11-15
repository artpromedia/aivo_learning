/**
 * Which stage-page entries ask the K switch (contract K2 "Stage mounting").
 *
 * Only a plain lesson launch may become a kindergarten stage. Every entry
 * that names something the lesson shell owns stays on the lesson shell:
 * homework mode, a deep-linked holiday item / homework intake / teacher
 * assignment, an exact `?resume=` of a saved lesson-shell session (the
 * learner-home mission CTA resumes THAT session; the K stage would drop it),
 * and a targeted `?topic=` or `?graphSkillId=` link (O3: the lesson shell
 * teaches that topic or skill; the K stage would drop the target). Pass the
 * values the page forwards to the lesson shell (trimmed; empty is absent).
 *
 * Kept free of "use client" so the server stage page can call it.
 */
export interface StageEntry {
  mode?: string;
  holidayItem?: string;
  intakeId?: string;
  assignmentId?: string;
  resumeSessionId?: string;
  /** The open topic the page forwards to the lesson shell (`?topic=`). */
  openTopic?: string;
  /** The graph skill the page forwards to the lesson shell (`?graphSkillId=`). */
  graphSkillId?: string;
}

export function isPlainLessonEntry(entry: StageEntry): boolean {
  return (
    entry.mode !== "homework" &&
    !entry.holidayItem &&
    !entry.intakeId &&
    !entry.assignmentId &&
    !entry.resumeSessionId &&
    !entry.openTopic &&
    !entry.graphSkillId
  );
}
