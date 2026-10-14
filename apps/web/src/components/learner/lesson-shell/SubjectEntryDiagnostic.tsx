"use client";
import * as React from "react";
import { useSubjectEntryDiagnostic } from "@/lib/lesson-shell/useSubjectEntryDiagnostic";

export function SubjectEntryDiagnostic({ sessionId }: { sessionId: string }) {
  const { entry, error, saving, retry, submit } =
    useSubjectEntryDiagnostic(sessionId);
  const [open, setOpen] = React.useState(false);
  const [work, setWork] = React.useState("");
  const [assistance, setAssistance] = React.useState<
    "independent" | "supported" | "partner_transcribed"
  >("independent");
  return (
    <section
      aria-label="Optional subject entry check"
      className="my-3 rounded-xl border p-3"
    >
      <p>
        This check does not establish a skill level. You can keep learning with
        support.
      </p>
      {error && (
        <p role="alert">
          Entry check could not be saved or loaded.{" "}
          <button type="button" onClick={retry}>
            Retry
          </button>
        </p>
      )}
      {entry?.status === "COMPLETED" ? (
        <p role="status">
          Work sample saved for review. No grade or diagnosis has been assigned.
        </p>
      ) : (
        <>
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            Optional one-task check
          </button>
          {open && entry && (
            <div>
              <p>{entry.objective}</p>
              <p>{entry.prompt}</p>
              <p>{entry.accommodationRule}</p>
              <label>
                Work sample or transcription
                <textarea
                  value={work}
                  maxLength={4000}
                  onChange={(e) => setWork(e.target.value)}
                />
              </label>
              <label>
                Response support
                <select
                  value={assistance}
                  onChange={(e) =>
                    setAssistance(e.target.value as typeof assistance)
                  }
                >
                  <option value="independent">I responded without help</option>
                  <option value="supported">I used help</option>
                  <option value="partner_transcribed">
                    A partner transcribed my response
                  </option>
                </select>
              </label>
              <button
                type="button"
                disabled={saving || !work.trim()}
                onClick={() => void submit(work, assistance)}
              >
                {saving ? "Saving…" : "Save for review"}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
