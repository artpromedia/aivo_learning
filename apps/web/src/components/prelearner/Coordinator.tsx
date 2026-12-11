import * as React from "react";
import { OfficialRecordPanel } from "./OfficialRecordPanel";
import { BookOpen } from "lucide-react";
import {
  canStart,
  countCompleted,
  formatAnswer,
  visibleQuestions,
  type CorrectionHistory,
  type RequestRow,
} from "@aivo/prelearner";
import {
  Actions,
  Avatar,
  Button,
  Card,
  Heading,
  Note,
  Recovery,
  roleLabels,
  Tag,
  Time,
  type Flow,
} from "./UI";
import { EvidenceLine } from "./Question";
export function History({ history }: { history?: CorrectionHistory }) {
  if (!history) return null;
  return (
    <>
      {history.priorSubmissions.length > 0 && (
        <div className="note">
          <h3>Earlier submitted versions</h3>
          {history.priorSubmissions.map((s) => (
            <p key={s.revision}>
              Version {s.revision} · {s.respondentName} ·{" "}
              <Time value={s.submittedAt} />
            </p>
          ))}
        </div>
      )}
      {history.followUps.length > 0 && (
        <div className="note">
          <h3>For a future discovery review</h3>
          <p className="fine">
            These later notes leave the started discovery unchanged.
          </p>
          {history.followUps.map((f, i) => (
            <div className="answerrow" key={f.at + i}>
              <b>
                {f.respondentName} · <Time value={f.at} />
              </b>
              <p>{f.body}</p>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
export function Coordinator({
  flow,
  homeHref,
}: {
  flow: Flow;
  homeHref: string;
}) {
  const { screen, board: b, plan, actions: a, loading } = flow;
  const [picked, setPicked] = React.useState<string[]>([]);
  const [withdraw, setWithdraw] = React.useState(false);
  React.useEffect(() => {
    setWithdraw(false);
    setPicked([]);
  }, [screen, flow.selectedRequestId, b?.cycleId]);
  if (!b)
    return (
      <Recovery
        title="Preparation board unavailable"
        homeHref={homeHref}
        retry={a.reload}
      />
    );
  const subject = b.learnerName + " · " + b.sourceName,
    active = b.requests.filter((r) => r.status !== "revoked");
  const count = countCompleted(b),
    ready = canStart(b),
    space = b.source === "family" ? "family" : "school";
  function row(r: RequestRow) {
    return (
      <div className="person-row" key={r.requestId}>
        <Avatar person={r.person} />
        <div className="identity">
          <b>
            {r.person.name}
            {r.self ? " · You" : ""}
          </b>
          <small>
            {roleLabels[r.role]}
            {r.accessLost ? " · access ended" : ""}
          </small>
        </div>
        <Tag status={r.status} />
        <Button
          disabled={loading}
          onClick={() => void (r.self ? a.own() : a.details(r.requestId))}
        >
          {r.self
            ? r.status === "submitted"
              ? "View receipt"
              : r.status === "draft"
                ? "Resume"
                : "Start"
            : "Details"}
        </Button>
      </div>
    );
  }
  const back = <Button onClick={a.home}>Back to board</Button>;
  if (screen === "CO1")
    return (
      <>
        <Heading
          eyebrow={b.sourceName + " / Discovery"}
          title="Prepare discovery"
          subtitle={
            "Collect observations for " +
            b.learnerName +
            " before their first discovery session."
          }
        />
        <section className="hero">
          <div>
            <p className="kicker">Discovery preparation</p>
            <h2>
              {b.started
                ? "Discovery has started"
                : !b.collectionAuthorized
                  ? "Collection decision pending"
                  : ready
                    ? "Ready for discovery"
                    : "Collecting observations"}
            </h2>
            <p>
              {b.started
                ? "The discovery plan uses the submitted reports recorded at the start."
                : !b.collectionAuthorized
                  ? "An authorized guardian or school privacy process must record the collection decision. Completing an adult assessment does not supply it."
                  : ready
                    ? "Every requested assessment is in. The learner can begin when they are ready."
                    : active.length === 1
                      ? "Begin with your own assessment. Choose the other adults whose observations you need."
                      : active.length -
                        count +
                        " of " +
                        active.length +
                        " requested assessments still need a submission."}
            </p>
            <Actions>
              {!b.collectionAuthorized ? (
                <Button onClick={a.reload}>Check decision again</Button>
              ) : (
                <>
                  {(b.started || ready) && (
                    <Button primary onClick={() => void a.showPlan()}>
                      See discovery plan
                    </Button>
                  )}
                  {!b.started && (
                    <Button primary={!ready} onClick={a.choose}>
                      {ready ? "Add respondents" : "Choose respondents"}
                    </Button>
                  )}
                </>
              )}
            </Actions>
          </div>
          <div
            className="ring"
            style={
              {
                "--turn":
                  (active.length
                    ? Math.round((count * 100) / active.length)
                    : 0) + "%",
              } as React.CSSProperties
            }
          >
            <div>
              <strong>
                {count} / {active.length}
              </strong>
              <small>submitted</small>
            </div>
          </div>
        </section>
        {ready && (
          <OfficialRecordPanel
            key={JSON.stringify([b.tenantId, b.cycleId, b.learnerId, b.coordinatorId])}
            learnerId={b.learnerId}
            name={b.learnerName}
            homeHref={homeHref}
          />
        )}
        <div className="cols">
          <div className="stack">
            <Card>
              <div className="cardhead">
                <div>
                  <h2>Assessments</h2>
                  <p className="fine">
                    Every active request counts toward readiness.
                  </p>
                </div>
                <span className="tag">{active.length} requested</span>
              </div>
              {active.map(row)}
              {active.length === 1 && !b.started && (
                <p className="board-note">
                  Only your assessment has been requested so far.
                </p>
              )}
            </Card>
            {b.requests.some((r) => r.status === "revoked") && (
              <Card>
                <h3>Withdrawn requests</h3>
                {b.requests.filter((r) => r.status === "revoked").map(row)}
              </Card>
            )}
          </div>
          <aside className="stack">
            <Card>
              <span className="sideicon">
                <BookOpen aria-hidden />
              </span>
              <h3>What shapes discovery?</h3>
              <p className="fine">
                See which observations are ready and which supports they suggest
                for this learner.
              </p>
              <Actions>
                <Button onClick={() => void a.showPlan()}>
                  See discovery plan
                </Button>
              </Actions>
            </Card>
            <Card>
              <h3>Selected record</h3>
              <p className="fine">{subject}</p>
              <p className="fine">
                {b.gradeLabel ? b.gradeLabel + " · " : ""}
                {space === "family" ? "Family" : "School"} preparation
              </p>
            </Card>
          </aside>
        </div>
      </>
    );
  if (!b.collectionAuthorized)
    return (
      <Recovery
        title="Collection decision pending"
        description="The account or school privacy contact must confirm the collection decision before submitted observations can be used here."
        homeHref={homeHref}
        retry={a.reload}
      />
    );
  if (screen === "CO2")
    return (
      <>
        <Heading
          eyebrow="Prepare discovery"
          title="Choose respondents"
          subtitle={
            "Request an assessment about " +
            b.learnerName +
            " from an adult with current access in this " +
            space +
            "."
          }
        />
        <Card>
          <div className="cardhead">
            <div>
              <h2>
                {space === "family" ? "Family team" : "In-school support team"}
              </h2>
              <p className="fine">{subject}</p>
            </div>
          </div>
          {b.eligible.map((p) => {
            const exists = active.some((r) => r.person.id === p.id),
              ended = b.requests.some(
                (r) => r.person.id === p.id && r.accessLost,
              );
            return (
              <label key={p.id} className="pick-row">
                <input
                  type="checkbox"
                  checked={picked.includes(p.id)}
                  disabled={loading || exists || ended || b.started}
                  onChange={(e) =>
                    setPicked(
                      e.target.checked
                        ? [...picked, p.id]
                        : picked.filter((id) => id !== p.id),
                    )
                  }
                />
                <Avatar person={p} />
                <span className="identity">
                  <b>{p.name}</b>
                  <small>
                    {roleLabels[p.role]}
                    {p.email ? " · " + p.email : ""}
                  </small>
                </span>
                {(exists || ended) && (
                  <span className="tag">
                    {exists ? "Requested" : "Access ended"}
                  </span>
                )}
              </label>
            );
          })}
          {!b.eligible.length && (
            <p className="board-note">
              No eligible respondents are available for this learner.
            </p>
          )}
          <Actions>
            <Button
              primary
              disabled={loading || !picked.length || b.started}
              onClick={() => void a.send(picked)}
            >
              Send requests
            </Button>
            {back}
          </Actions>
        </Card>
        <Note>
          {space === "school"
            ? "The assigned teacher provisions staff in the learner’s in-school support team. An assessment request reaches an existing member for this learner and school."
            : "Each request belongs to one person, one learner and this preparation cycle. The learner’s family team determines who is available here."}
        </Note>
      </>
    );
  if (screen === "CO3") {
    const r = b.requests.find((x) => x.requestId === flow.selectedRequestId);
    if (!r) return <Recovery homeHref={homeHref} />;
    const editable =
      !b.started &&
      !r.self &&
      !r.accessLost &&
      r.status !== "revoked" &&
      r.status !== "submitted";
    const resendable = r.status !== "declined";
    return (
      <>
        <Heading
          eyebrow="Prepare discovery"
          title="Request activity"
          subtitle={subject}
        />
        <div className="cols">
          <Card>
            <div className="row">
              <Avatar person={r.person} />
              <div className="identity">
                <h2>{r.person.name}</h2>
                <small>{roleLabels[r.role]}</small>
              </div>
              <Tag status={r.status} />
            </div>
            <div className="divider" />
            <p>
              {r.status === "submitted"
                ? "The submission is filed with this learner and cycle."
                : r.status === "revoked"
                  ? "This request is closed. Its link cannot submit answers."
                  : r.status === "declined"
                    ? "This request still blocks discovery. Review the decline and decide whether to withdraw it."
                    : r.status === "expired"
                      ? "The link has expired. Resend it or withdraw the outstanding request."
                      : "This assessment is required before discovery starts."}
            </p>
            {editable &&
              (withdraw ? (
                <div className="note">
                  <h3>Withdraw this request?</h3>
                  <p>
                    This closes {r.person.name}’s request for {subject}. Their
                    unfinished answers will not shape discovery. They will no
                    longer count as outstanding.
                  </p>
                  <Actions>
                    <Button
                      danger
                      disabled={loading}
                      onClick={() => void a.manage("withdraw")}
                    >
                      Withdraw this request
                    </Button>
                    <Button onClick={() => setWithdraw(false)}>
                      Keep request
                    </Button>
                  </Actions>
                </div>
              ) : (
                <Actions>
                  {resendable && (
                    <Button
                      disabled={loading}
                      onClick={() => void a.manage("resend")}
                    >
                      {r.status === "expired"
                        ? "Send new link"
                        : "Resend request"}
                    </Button>
                  )}
                  {["requested", "draft"].includes(r.status) && (
                    <Button
                      disabled={loading}
                      onClick={() => void a.manage("remind")}
                    >
                      Send reminder
                    </Button>
                  )}
                  <Button danger onClick={() => setWithdraw(true)}>
                    Withdraw request
                  </Button>
                </Actions>
              ))}
            <History
              history={plan?.histories?.find(
                (h) => h.requestId === r.requestId,
              )}
            />
            {r.status === "submitted" && (
              <Actions>
                <Button primary onClick={() => void a.showPlan(r.requestId)}>
                  View submitted input
                </Button>
              </Actions>
            )}
            <Actions>{back}</Actions>
          </Card>
          <Card>
            <h3>Delivery and status</h3>
            <ul className="timeline">
              {r.events.map((e, i) => (
                <li key={e.at + i}>
                  {e.text}
                  <small>
                    <Time value={e.at} />
                  </small>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </>
    );
  }
  if (!plan)
    return (
      <Recovery
        title="Discovery plan is unavailable"
        homeHref={homeHref}
        retry={a.reload}
      />
    );
  const chosen = plan.reports.find(
    (r) => r.requestId === flow.reportId || r.submissionId === flow.reportId,
  );
  return (
    <>
      <Heading
        eyebrow={b.sourceName}
        title="How observations shape discovery"
        subtitle={
          b.learnerName +
          " · " +
          (plan.frozenAt ? "Plan saved when discovery started" : "Plan preview")
        }
      />
      <div className="stack">
        <section className="hero">
          <div>
            <p className="kicker">
              {plan.frozenAt ? "Saved plan" : "Working plan"}
            </p>
            <h2>
              {!plan.reports.length
                ? "Waiting for the first report"
                : plan.disagreements.length
                  ? "Keep both perspectives"
                  : "Plan the opening activity"}
            </h2>
            <p>{plan.summary}</p>
          </div>
          <span className="sideicon">
            <BookOpen aria-hidden />
          </span>
        </section>
        {chosen && (
          <Card>
            <h2>{chosen.respondentName}’s submitted input</h2>
            <p className="fine">
              {subject} · {roleLabels[chosen.role]} ·{" "}
              <Time value={chosen.submittedAt} />
            </p>
            <History
              history={plan.histories?.find(
                (h) => h.requestId === chosen.requestId,
              )}
            />
            {visibleQuestions(
              chosen.role,
              b.learnerName,
              b.ageBand,
              chosen.answers,
            )
              .filter((x) => chosen.answers[x.key])
              .map((x) => (
                <div className="answerrow" key={x.key}>
                  <strong>{x.question.label}</strong>
                  <p>{formatAnswer(x.question, chosen.answers[x.key])}</p>
                  <EvidenceLine cell={chosen.answers[x.key]} />
                </div>
              ))}
            <Button onClick={a.closeReport}>Close response</Button>
          </Card>
        )}
        <Card>
          <h2>Submitted observations</h2>
          {!plan.reports.length && (
            <p className="board-note">
              An adult’s draft stays private until they submit.
            </p>
          )}
          {plan.reports.map((r) => {
            const settings = [
              ...new Set(
                Object.values(r.answers).flatMap((c) => c.settings ?? []),
              ),
            ];
            return (
              <div key={r.submissionId} className="person-row">
                <Avatar person={{ name: r.respondentName, role: r.role }} />
                <div className="identity">
                  <b>{r.respondentName}</b>
                  <small>
                    {roleLabels[r.role]} ·{" "}
                    {settings.join(", ") || "setting not reported"} ·{" "}
                    <Time value={r.submittedAt} />
                  </small>
                </div>
                <Button onClick={() => void a.showPlan(r.requestId)}>
                  View answers
                </Button>
              </div>
            );
          })}
        </Card>
        <Card>
          <h2>What the learner will experience</h2>
          <p>
            {plan.reports.length
              ? "Opening activity: " + plan.activityTitle + "."
              : "The opening activity will appear after reports are submitted."}
          </p>
          <p className="fine">
            {plan.supports.length
              ? "Available opening supports: " +
                plan.supports.join(" and ") +
                "."
              : "Pictures, read-aloud and time to answer are available as accessibility options."}
          </p>
          <p className="fine">
            Discovery checks the learner’s response directly. Adult observations
            guide how to present it.
          </p>
        </Card>
        <div>{back}</div>
      </div>
    </>
  );
}
