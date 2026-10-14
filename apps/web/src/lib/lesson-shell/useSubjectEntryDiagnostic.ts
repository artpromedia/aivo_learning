import * as React from "react";
import type { SubjectEntryDiagnostic } from "@aivo/aivo-intelligence-contracts";
import { jsonCall } from "@/lib/api/lesson-shell";

const ROOT = "/api/bff/assessment/api/assessment/subject-entry";

/** No cached local assessment, score, completion or fallback on an outage. */
export function useSubjectEntryDiagnostic(sessionId: string) {
  const [entry, setEntry] = React.useState<SubjectEntryDiagnostic | null>(null);
  const [error, setError] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [retry, setRetry] = React.useState(0);
  const activeSession = React.useRef(sessionId);
  activeSession.current = sessionId;
  React.useEffect(() => {
    let live = true;
    setEntry(null);
    setSaving(false);
    setError(false);
    void jsonCall<SubjectEntryDiagnostic>(ROOT, { sessionId })
      .then((result) => {
        if (!live) return;
        if (activeSession.current !== sessionId) return;
        if (result.status === "success" && result.data) setEntry(result.data);
        else setError(true);
      })
      .catch(() => {
        if (live) setError(true);
      });
    return () => {
      live = false;
    };
  }, [sessionId, retry]);
  const submit = async (
    work: string,
    assistance: "independent" | "supported" | "partner_transcribed",
  ) => {
    if (!entry || saving || !work.trim()) return;
    setSaving(true);
    setError(false);
    try {
      const result = await jsonCall<SubjectEntryDiagnostic>(
        `${ROOT}/${entry.attemptId}/respond`,
        {
          work,
          assistance,
        },
      );
      if (activeSession.current !== sessionId) return;
      if (result.status === "success" && result.data) setEntry(result.data);
      else setError(true);
    } catch {
      if (activeSession.current === sessionId) setError(true);
    } finally {
      if (activeSession.current === sessionId) setSaving(false);
    }
  };
  return { entry, error, saving, retry: () => setRetry((n) => n + 1), submit };
}
