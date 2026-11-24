import * as React from "react";
import {
  formatAnswer,
  questionAnswered,
  roleLabels,
  visibleQuestions,
  type Task,
} from "@aivo/prelearner";
import {
  Actions,
  Button,
  Card,
  Heading,
  Recovery,
  Time,
  type Flow,
} from "./UI";
import { Question, EvidenceLine } from "./Question";
import { History } from "./Coordinator";
const sourceName = (t: Task) => (t.source === "district" ? "School" : "Family");
function Progress({ flow }: { flow: Flow }) {
  const { task: t, draft: d, actions: a } = flow;
  if (!t || !d) return null;
  const items = visibleQuestions(
    t.role,
    t.learnerName,
    t.ageBand,
    d.answers,
  ).filter((x) => !x.question.optional);
  const n = items.filter((x) =>
    questionAnswered(x.question, d.answers[x.key]),
  ).length;
  const labels: Record<typeof d.status, string> = {
    loading: "Opening your saved answers…",
    ready: "Ready to begin",
    "saving-device": "Saving on this device…",
    "saved-device": "Saved on this device · waiting to sync",
    syncing: "Saved on this device · syncing…",
    synced: "Synced",
    "device-error": "Save failed. Keep this page open and retry.",
    "sync-error": "Saved on this device · sync failed.",
    "auth-required": "Sign in again to continue syncing.",
    conflict: "Two versions need review.",
    revoked: "Access to this request has ended.",
  };
  return (
    <>
      <div className="pf-progress">
        <div>
          <strong>
            {n} of {items.length} required answers
          </strong>
          <span role="status">
            {labels[d.status]}
            {d.status === "synced" && d.savedAt && (
              <>
                {" "}
                · <Time value={d.savedAt} />
              </>
            )}
          </span>
        </div>
        <progress
          aria-label="Required answers complete"
          value={n}
          max={items.length || 1}
        />
      </div>
      {["device-error", "sync-error", "saved-device"].includes(d.status) && (
        <Actions>
          <Button onClick={a.retrySave}>Retry save</Button>
        </Actions>
      )}
      {d.status === "conflict" && (
        <Card>
          <h2>Review overlapping edits</h2>
          <p>
            These questions changed on both devices. Other edits will be
            combined.
          </p>
          {d.conflictKeys.map((key) => {
            const q = visibleQuestions(t.role, t.learnerName, t.ageBand, {
              ...d.answers,
              ...d.conflictRemote,
            }).find((x) => x.key === key)?.question;
            return (
              <div key={key}>
                <h3>{q?.label || key}</h3>
                <p>
                  <b>This device</b>{" "}
                  {q
                    ? formatAnswer(q, d.answers[key]) || "Cleared"
                    : "Changed value"}
                </p>
                <EvidenceLine cell={d.answers[key]} />
                <p>
                  <b>Synced version</b>{" "}
                  {q
                    ? formatAnswer(q, d.conflictRemote?.[key]) || "Cleared"
                    : "Changed value"}
                </p>
                <EvidenceLine cell={d.conflictRemote?.[key]} />
              </div>
            );
          })}
          <Actions>
            <Button primary onClick={() => void a.resolveConflict("local")}>
              Keep this device’s overlapping edits
            </Button>
            <Button onClick={() => void a.resolveConflict("server")}>
              Keep synced overlapping edits
            </Button>
          </Actions>
        </Card>
      )}
    </>
  );
}
export function Respondent({
  flow,
  homeHref,
}: {
  flow: Flow;
  homeHref: string;
}) {
  const { screen, task: t, draft: d, actions: a, loading } = flow;
  const [agreed, setAgreed] = React.useState(false),
    [declining, setDeclining] = React.useState(false),
    [attested, setAttested] = React.useState(false),
    [revising, setRevising] = React.useState(false),
    [correction, setCorrection] = React.useState("");
  React.useEffect(() => {
    setAgreed(false);
    setDeclining(false);
    setAttested(false);
    setRevising(false);
    setCorrection("");
  }, [screen, t?.requestId, t?.revision]);
  if (!t || !t.collectionAuthorized)
    return (
      <Recovery
        title="Collection is paused"
        description="This assessment can open after the authorized collection decision is in place."
        homeHref={homeHref}
        retry={a.reload}
      />
    );
  const src = sourceName(t),
    name = t.learnerName,
    list = visibleQuestions(t.role, name, t.ageBand, d?.answers ?? {}),
    idx = Math.max(
      0,
      list.findIndex((x) => x.key === d?.cursor),
    ),
    item = list[idx];
  const workspace = (
    <a href={homeHref} className="btn secondary recovery-link">
      Return to workspace
    </a>
  );
  if (screen === "R5") {
    const s = t.receipt;
    if (!s) return <Recovery homeHref={homeHref} />;
    return (
      <>
        <Heading
          eyebrow="Submission receipt"
          title="Your observations are saved"
          subtitle={name + " · " + src + " discovery round"}
        />
        <Card>
          <h2>Assessment received</h2>
          <dl>
            <dt>Submitted by</dt>
            <dd>
              {s.respondentName} · {roleLabels[s.role]}
            </dd>
            <dt>Submitted</dt>
            <dd>
              <Time value={s.submittedAt} />
            </dd>
            <dt>Version</dt>
            <dd>{s.revision}</dd>
            <dt>Request</dt>
            <dd>{s.requestId}</dd>
          </dl>
          <p>Your coordinator can now use these observations.</p>
          <details>
            <summary>Read my submitted answers</summary>
            {visibleQuestions(t.role, name, t.ageBand, s.answers)
              .filter((x) => s.answers[x.key])
              .map((x) => (
                <div className="pf-review-row" key={x.key}>
                  <div>
                    <strong>{x.question.label}</strong>
                    <p>{formatAnswer(x.question, s.answers[x.key])}</p>
                    <EvidenceLine cell={s.answers[x.key]} />
                  </div>
                </div>
              ))}
          </details>
          <History history={t.history} />
        </Card>
        <Card>
          {t.started ? (
            <>
              <h2>Correction for the next collection</h2>
              <p>
                Discovery has already started with this version. Record a
                correction for the coordinator to consider in the next
                collection.
              </p>
              <label>
                What should the coordinator know?
                <textarea
                  rows={3}
                  maxLength={1200}
                  value={correction}
                  onChange={(e) => setCorrection(e.target.value)}
                />
              </label>
              <Actions>
                <Button
                  primary
                  disabled={!correction.trim() || loading}
                  onClick={() => void a.followUp(correction.trim())}
                >
                  Send correction for next collection
                </Button>
              </Actions>
            </>
          ) : (
            <>
              <h2>Correct my assessment</h2>
              <p>
                You can revise your own observations before discovery starts.
                Reopening makes this assessment required again until you review
                and resubmit.
              </p>
              {revising ? (
                <>
                  <p>
                    <strong>Reopen this version for editing?</strong> Your
                    earlier submission will stay on file.
                  </p>
                  <Actions>
                    <Button primary disabled={loading} onClick={a.correct}>
                      Reopen my assessment
                    </Button>
                    <Button onClick={() => setRevising(false)}>
                      Keep submitted version
                    </Button>
                  </Actions>
                </>
              ) : (
                <Actions>
                  <Button onClick={() => setRevising(true)}>
                    Start a correction
                  </Button>
                </Actions>
              )}
            </>
          )}
        </Card>
        <Actions>{workspace}</Actions>
      </>
    );
  }
  if (screen === "R2") {
    const known = !!t.consentedAt;
    return (
      <>
        <Heading
          eyebrow={src + " input"}
          title={known ? "Return to your assessment" : "Before you begin"}
          subtitle={name + " · " + roleLabels[t.role]}
        />
        <Card>
          {known ? (
            <>
              <h2>{item?.question.label || "Your first question"}</h2>
              <p>
                Resume at question {idx + 1} of {list.length}.
              </p>
              <Progress flow={flow} />
            </>
          ) : (
            <>
              <h2>How your observations will be used</h2>
              <p>
                You are answering about {name} for this {src.toLowerCase()}{" "}
                discovery round. Your submission includes your name, role and
                time of submission. The coordinator can review it and AIVO can
                use it to plan discovery. Other respondents and the learner do
                not see your individual responses here.
              </p>
              <label className="pf-opt">
                <input
                  type="checkbox"
                  checked={agreed}
                  onChange={(e) => setAgreed(e.target.checked)}
                />
                <span>
                  I understand this use of my observations and agree to
                  contribute.
                </span>
              </label>
            </>
          )}
        </Card>
        <Card>
          <Actions>
            <Button
              primary
              disabled={loading || (!known && !agreed)}
              onClick={known ? a.enter : a.begin}
            >
              {known ? "Resume at this question" : "Begin assessment"}
            </Button>
            {!t.self && (
              <Button onClick={() => setDeclining(true)}>
                Decline request
              </Button>
            )}
            {workspace}
          </Actions>
          {declining && (
            <>
              <p>
                Declining leaves this request on the coordinator’s board. They
                can remove or replace it.
              </p>
              <Actions>
                <Button disabled={loading} onClick={a.decline}>
                  Confirm decline
                </Button>
                <Button onClick={() => setDeclining(false)}>
                  Keep request
                </Button>
              </Actions>
            </>
          )}
        </Card>
      </>
    );
  }
  if (!d || !item)
    return (
      <Recovery
        title="Your draft could not be opened"
        homeHref={homeHref}
        retry={a.reload}
      />
    );
  const sections = [
    ...new Map(list.map((x) => [x.section.key, x.section])).values(),
  ];
  if (screen === "R4") {
    const missing = list.filter(
      (x) =>
        !x.question.optional && !questionAnswered(x.question, d.answers[x.key]),
    );
    return (
      <>
        <Heading
          eyebrow={"Assessment for " + name}
          title="Review your observations"
          subtitle={roleLabels[t.role] + " · " + src + " assessment"}
        />
        <Progress flow={flow} />
        <Card>
          {missing.length ? (
            <p className="pf-alert">
              {missing.length} required{" "}
              {missing.length === 1 ? "answer needs" : "answers need"}{" "}
              attention.
            </p>
          ) : (
            <p>Every required question has a response.</p>
          )}
          {sections.map((s) => (
            <details
              key={s.key}
              open={
                missing.some((i) => i.section.key === s.key) ? true : undefined
              }
            >
              <summary>{s.eyebrow}</summary>
              {list
                .filter((x) => x.section.key === s.key)
                .map((x) => (
                  <div className="pf-review-row" key={x.key}>
                    <div>
                      <strong>{x.question.label}</strong>
                      <p>
                        {formatAnswer(x.question, d.answers[x.key]) ||
                          (x.question.optional
                            ? "Skipped (optional)"
                            : "Needs an answer")}
                      </p>
                      <EvidenceLine cell={d.answers[x.key]} />
                    </div>
                    <Button onClick={() => void a.jump(x.key)}>
                      Edit {x.question.label}
                    </Button>
                  </div>
                ))}
            </details>
          ))}
        </Card>
        <Card>
          <h2>Submit this assessment</h2>
          <p>
            Your signed response will be attached to {name}’s{" "}
            {src.toLowerCase()} record. You can reopen it for a correction until
            discovery starts. A new submission keeps the earlier version on
            file.
          </p>
          <label className="pf-opt">
            <input
              type="checkbox"
              checked={attested}
              onChange={(e) => setAttested(e.target.checked)}
            />
            <span>These answers reflect my own observations.</span>
          </label>
          <Actions>
            <Button
              primary
              disabled={loading || !attested}
              onClick={() => void a.submit(attested)}
            >
              Submit my observations
            </Button>
            <Button onClick={a.saveExit}>Save and exit</Button>
          </Actions>
        </Card>
      </>
    );
  }
  const mode = d.answers["educationContext.EDU-MODE"]?.v;
  return (
    <>
      <Heading
        eyebrow={"Assessment for " + name}
        title={item.section.title}
        subtitle={roleLabels[t.role] + " · " + src + " observations"}
      />
      <Progress flow={flow} />
      <nav className="pf-jump" aria-label="Assessment sections">
        <label>
          Jump to a section
          <select
            value={item.section.key}
            onChange={(e) => {
              const next = list.find((x) => x.section.key === e.target.value);
              if (next) void a.jump(next.key);
            }}
          >
            {sections.map((s) => (
              <option key={s.key} value={s.key}>
                {s.eyebrow}
              </option>
            ))}
          </select>
        </label>
        <Button onClick={a.review}>Review answers</Button>
      </nav>
      <div className="pf-grid">
        <nav className="pf-nav" aria-label="Assessment sections">
          <h2>Sections</h2>
          {sections.map((s) => {
            const entries = list.filter((x) => s.key === x.section.key),
              required = entries.filter((x) => !x.question.optional);
            return (
              <button
                key={s.key}
                type="button"
                aria-current={s.key === item.section.key ? "step" : undefined}
                onClick={() => void a.jump(entries[0].key)}
              >
                {s.eyebrow}{" "}
                <span>
                  {
                    required.filter((x) =>
                      questionAnswered(x.question, d.answers[x.key]),
                    ).length
                  }
                  /{required.length}
                </span>
              </button>
            );
          })}
          <button type="button" onClick={a.review}>
            Review answers
          </button>
        </nav>
        <Card>
          <Question
            key={item.key}
            q={item.question}
            section={item.section.eyebrow}
            idx={idx}
            total={list.length}
            task={t}
            mode={typeof mode === "string" ? mode : undefined}
            cell={d.answers[item.key] ?? {}}
            edit={(v) => void a.edit(item.key, v)}
          />
          <Actions>
            <Button onClick={a.back}>Back</Button>
            {item.question.optional && (
              <Button onClick={a.next}>Skip optional question</Button>
            )}
            <Button primary onClick={a.next}>
              {idx === list.length - 1 ? "Review answers" : "Next"}
            </Button>
          </Actions>
          <Actions>
            <Button onClick={a.saveExit}>Save and exit</Button>
          </Actions>
        </Card>
      </div>
    </>
  );
}
