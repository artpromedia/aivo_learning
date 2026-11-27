"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import type {
  DiscoverySupport,
  DiscoveryEvidenceReport,
  DiscoveryResultsReport,
  DiscoveryReviewState,
} from "@aivo/aivo-intelligence-contracts";
import { Frame } from "./Frame";
import { browserDiscoveryClient } from "./service";
import { supportChoices } from "./supports";
import styles from "./Discovery.module.css";

type Report = DiscoveryResultsReport | DiscoveryEvidenceReport;
const statusLabels: Record<Report["rows"][number]["status"], string> = {
  measured_point: "Measured level",
  measured_range: "Measured range",
  instructional_start: "Suggested starting point",
  provisional: "Provisional",
  observed: "Observed",
  insufficient: "Insufficient evidence",
  pending: "Pending",
  not_assessed: "Not assessed",
};
type Context = NonNullable<
  Extract<
    DiscoveryReviewState,
    { status: "awaiting_review" | "ready" }
  >["context"]
>;
function ReportContent({
  report,
  context,
}: {
  report: Report;
  context?: Context;
}) {
  return (
    <article className={styles.report} aria-label="Discovery assessment report">
      <header>
        <h2>{report.learnerName}’s discovery results</h2>
        <p>Enrolled grade: {report.enrolledGrade}</p>
        <p>
          Assessment completed:{" "}
          {new Date(report.completedAt).toLocaleDateString()} ·{" "}
          {report.profileVersion === null
            ? "Evidence only"
            : "Profile version " + report.profileVersion}
        </p>
      </header>
      <div className={styles.rows}>
        {report.rows.map((row) => (
          <section key={row.key}>
            <p className={styles.label}>{row.domain}</p>
            <h3>{row.strand}</h3>
            <p>
              <strong>{row.result}</strong> · {statusLabels[row.status]}
            </p>
            <dl>
              <dt>Source</dt>
              <dd>
                {row.status === "not_assessed" || row.status === "pending"
                  ? "No assessed level available"
                  : row.sourceRefs.length
                    ? "Learner assessment"
                    : "See evidence statement"}
              </dd>
              <dt>Evidence</dt>
              <dd>{row.evidence}</dd>
              <dt>Confidence</dt>
              <dd>{row.confidence}</dd>
              <dt>Next step</dt>
              <dd>{row.nextStep}</dd>
              {row.measurement && (
                <>
                  <dt>Measured working level</dt>
                  <dd>
                    {row.measurement.gradeLow === row.measurement.gradeHigh
                      ? "Grade " + row.measurement.gradeLow
                      : "Grades " +
                        row.measurement.gradeLow +
                        "–" +
                        row.measurement.gradeHigh}
                  </dd>
                  <dt>Measurement scale</dt>
                  <dd>
                    {row.measurement.scaleKey} · version{" "}
                    {row.measurement.scaleVersion}
                  </dd>
                </>
              )}
              {row.sourceRefs.length > 0 && (
                <>
                  <dt>Source references</dt>
                  <dd>{row.sourceRefs.join(", ")}</dd>
                </>
              )}
            </dl>
          </section>
        ))}
      </div>
      <h3>Supports in this profile</h3>
      {report.supports.length ? (
        <ul>
          {report.supports.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
      ) : (
        <p>No supports were listed in this report.</p>
      )}
      {context ? (
        <>
          <h3>Reported fields and learner choices</h3>
          {context.fields.length ? (
            <dl>
              {context.fields.map((f, i) => (
                <React.Fragment key={i}>
                  <dt>{f.field}</dt>
                  <dd>
                    {f.value} · {f.source}
                  </dd>
                </React.Fragment>
              ))}
            </dl>
          ) : (
            <p>No reported fields were provided for this profile.</p>
          )}
          {context.conflicts.length > 0 && (
            <>
              <h3>Sources that differ</h3>
              <ul>
                {context.conflicts.map((c, i) => (
                  <li key={i}>
                    <strong>{c.field}</strong>
                    <ul>
                      {c.values.map((v, j) => (
                        <li key={j}>
                          {v.value} · {v.source}
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      ) : (
        <p>
          Field-level reported source information is unavailable for this
          report.
        </p>
      )}
    </article>
  );
}

/** Caller keys this component by learnerId and sessionId to clear private state on navigation. */
export function DiscoveryReview({
  learnerId,
  sessionId,
  reportId,
  legacy,
  assessmentHref,
  approvedHref,
}: {
  learnerId: string;
  sessionId?: string;
  reportId?: string;
  legacy?: React.ReactNode;
  assessmentHref: string;
  /** J4: where an approval continues — the Virtual Brain build in onboarding. */
  approvedHref?: string;
}) {
  const client = React.useMemo(
    () => browserDiscoveryClient(learnerId),
    [learnerId],
  );
  const [state, setState] = React.useState<DiscoveryReviewState>();
  const [previous, setPrevious] = React.useState<{
    id: string;
    sessionId: string;
    version: number;
  } | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [editing, setEditing] = React.useState(false);
  const [accepted, setAccepted] = React.useState("");
  const [failure, setFailure] = React.useState(false);
  const active = React.useRef(true),
    lock = React.useRef(false);
  const load = React.useCallback(
    async (fn: () => Promise<DiscoveryReviewState>) => {
      if (lock.current) return;
      lock.current = true;
      setBusy(true);
      setFailure(false);
      try {
        const next = await fn();
        if (active.current) setState(next);
      } catch {
        if (active.current) {
          setState(undefined);
          setFailure(true);
        }
      } finally {
        lock.current = false;
        if (active.current) setBusy(false);
      }
    },
    [],
  );
  const approving = React.useRef(false);
  React.useEffect(() => {
    if (!approving.current || state === undefined) return;
    approving.current = false;
    if (approvedHref && state.status === "ready") window.location.assign(approvedHref);
  }, [state, approvedHref]);
  const refresh = React.useCallback(
    () => load(() => client.report(sessionId, reportId)),
    [load, client, sessionId, reportId],
  );
  React.useEffect(() => {
    active.current = true;
    void refresh();
    return () => {
      active.current = false;
    };
  }, [refresh]);
  React.useEffect(() => {
    if (state?.status === "not_started") return;
    const poll = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const timer = window.setInterval(
      poll,
      state?.status === "preparing" ? 7000 : 45000,
    );
    window.addEventListener("focus", poll);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", poll);
    };
  }, [refresh, state?.status]);
  if (!state)
    return (
      <Frame id="FN3" title="Discovery results">
        {failure ? (
          <p role="alert">
            The report could not be opened.{" "}
            <button onClick={() => void refresh()}>Try again</button>
          </p>
        ) : (
          <p role="status">Opening the report…</p>
        )}
      </Frame>
    );
  if (state.status === "not_started")
    return legacy && !sessionId && !reportId ? (
      <>{legacy}</>
    ) : (
      <Frame id="FN3" title="No discovery results yet">
        <p>The report will appear here after assessment.</p>
      </Frame>
    );
  if (state.status === "unavailable")
    return (
      <Frame id="FN5" title="Discovery report unavailable">
        <p role="alert">{state.message}</p>
        {state.retryable && (
          <button disabled={busy} onClick={() => void refresh()}>
            Reload report
          </button>
        )}
      </Frame>
    );
  const report = "report" in state ? state.report : undefined;
  if (!report)
    return (
      <Frame
        id={state.status === "needs_evidence" ? "FN5" : "FN1"}
        title={
          state.status === "needs_evidence"
            ? "More evidence is needed"
            : "Preparing discovery results"
        }
      >
        <p role="status">
          {state.status === "needs_evidence"
            ? "An approvable profile is not available for this assessment."
            : "The learner’s responses are being reviewed. Results will appear here."}
        </p>
        <button disabled={busy} onClick={() => void refresh()}>
          Check again
        </button>
      </Frame>
    );
  const context = "context" in state ? state.context : undefined;
  const revisionKey = JSON.stringify([
    report.learnerId,
    report.sessionId,
    report.id,
    report.profileVersion,
  ]);
  const isSnapshot = !!reportId || state.status === "archived";
  const snapshotLink = (session: string, id: string) =>
    "/profile-review/" +
    encodeURIComponent(learnerId) +
    "?" +
    new URLSearchParams({ sessionId: session, reportId: id }).toString();
  return (
    <Frame
      id="FN3"
      title={
        isSnapshot ? "Discovery report snapshot" : "Review the learning profile"
      }
    >
      <p>
        {isSnapshot
          ? "This snapshot shows the assessment report for the requested version."
          : state.status === "ready"
            ? "This version has been approved for learning."
            : state.status === "needs_evidence"
              ? "These are the available results. More evidence is needed before this profile can be approved."
              : "Read each result before approving this version for learning."}
      </p>
      <ReportContent report={report} context={context} />
      {createPortal(
        <div data-discovery-print="" className={styles.print}>
          <ReportContent report={report} context={context} />
        </div>,
        document.body,
      )}
      <div className={styles.actions}>
        <button type="button" onClick={() => window.print()}>
          Print results
        </button>
        {!isSnapshot && (
          <a href={snapshotLink(report.sessionId, report.id)}>
            Open a read-only copy of this version
          </a>
        )}
        {previous && previous.id !== report.id && (
          <a href={snapshotLink(previous.sessionId, previous.id)}>
            View previous profile version {previous.version}
          </a>
        )}
        {!isSnapshot &&
          (state.status === "needs_evidence" || state.status === "ready") && (
            <a href={assessmentHref}>Open discovery visit</a>
          )}
      </div>
      {!isSnapshot && context?.canCorrect && report.profileVersion !== null && (
        <ReportCorrection
          key={revisionKey}
          context={context}
          busy={busy}
          onEditing={setEditing}
          save={(changes) => {
            setAccepted("");
            const version = report.profileVersion;
            if (version !== null)
              void load(async () => {
                const next = await client.correct(
                  {
                    reportId: report.id,
                    sessionId: report.sessionId,
                    profileVersion: version,
                  },
                  changes,
                );
                if (active.current && next.status === "awaiting_review")
                  setPrevious({
                    id: report.id,
                    sessionId: report.sessionId,
                    version,
                  });
                return next;
              });
          }}
        />
      )}
      {!isSnapshot &&
        state.status === "awaiting_review" &&
        report.profileVersion !== null && (
          <div className={styles.reviewAction}>
            <label className={styles.option}>
              <input
                type="checkbox"
                checked={accepted === revisionKey}
                onChange={(e) =>
                  setAccepted(e.target.checked ? revisionKey : "")
                }
              />
              I reviewed this assessment and the proposed learning profile.
            </label>
            <button
              className={styles.primary}
              disabled={editing || accepted !== revisionKey || busy}
              onClick={() => {
                const version = report.profileVersion;
                if (version === null || accepted !== revisionKey) return;
                setAccepted("");
                approving.current = true;
                void load(() =>
                  client.approve({
                    reportId: report.id,
                    sessionId: report.sessionId,
                    profileVersion: version,
                  }),
                );
              }}
            >
              Approve this version for learning
            </button>
          </div>
        )}
    </Frame>
  );
}

function ReportCorrection({
  context,
  busy,
  save,
  onEditing,
}: {
  context: Context;
  busy: boolean;
  onEditing: (editing: boolean) => void;
  save: (patch: { supports?: DiscoverySupport[]; theme?: string }) => void;
}) {
  const [open, setOpen] = React.useState(false);
  const [theme, setTheme] = React.useState(context.editable.theme || "");
  const [supports, setSupports] = React.useState(context.editable.supports);
  React.useEffect(() => {
    onEditing(open);
    return () => onEditing(false);
  }, [open, onEditing]);
  if (!open)
    return (
      <button onClick={() => setOpen(true)}>
        Correct my reported information
      </button>
    );
  const changedSupports = supportChoices.some(
    ([id]) => supports.includes(id) !== context.editable.supports.includes(id),
  );
  const changedTheme = theme.trim() !== (context.editable.theme || "");
  return (
    <section className={styles.reviewAction}>
      <h2>Correct my reported information</h2>
      <p>
        Changes create a new profile version for review. Observed assessment
        results keep their evidence.
      </p>
      <label>
        Reported interest or story setting
        <input
          type="text"
          maxLength={96}
          value={theme}
          onChange={(e) => setTheme(e.target.value)}
        />
      </label>
      <fieldset className={styles.choices}>
        <legend>Supports I reported</legend>
        {supportChoices.map(([id, name]) => (
          <label key={id} className={styles.option}>
            <input
              type="checkbox"
              checked={supports.includes(id)}
              onChange={(e) =>
                setSupports(
                  e.target.checked
                    ? [...supports, id]
                    : supports.filter((s) => s !== id),
                )
              }
            />
            {name}
          </label>
        ))}
      </fieldset>
      <div className={styles.actions}>
        <button
          disabled={
            busy ||
            !(changedTheme || changedSupports) ||
            (changedTheme && !theme.trim())
          }
          onClick={() =>
            save({
              ...(changedTheme ? { theme: theme.trim() } : {}),
              ...(changedSupports ? { supports } : {}),
            })
          }
        >
          Save correction for review
        </button>
        <button
          disabled={busy}
          onClick={() => {
            setTheme(context.editable.theme || "");
            setSupports(context.editable.supports);
            setOpen(false);
          }}
        >
          Cancel
        </button>
      </div>
    </section>
  );
}
