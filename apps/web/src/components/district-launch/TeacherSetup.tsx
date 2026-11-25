"use client";
import * as React from "react";
import Link from "next/link";
import {
  defaultTeachingGateway,
  TeachingServiceError,
  windows,
  type Campus,
  type ClassWindow,
  type Discrepancy,
  type Readback,
  type Section,
  type TeacherSetupGateway,
  type TeachingScreen,
} from "./TeacherSetupGateway";

export interface TeacherSetupProps {
  screen: TeachingScreen;
  gateway?: TeacherSetupGateway;
  schoolId?: string;
  invitationToken?: string;
  classId?: string;
  learnerId?: string;
}
type Resource<T> =
  | { key: string; kind: "loading" }
  | { key: string; kind: "error"; error: unknown }
  | { key: string; kind: "ready"; value: T };
function useRead<T>(key: string, load: (signal: AbortSignal) => Promise<T>) {
  const [state, setState] = React.useState<Resource<T>>({
    key,
    kind: "loading",
  });
  const [attempt, reload] = React.useReducer((v: number) => v + 1, 0);
  const version = key + ":" + attempt;
  React.useEffect(() => {
    const controller = new AbortController();
    setState({ key: version, kind: "loading" });
    load(controller.signal).then(
      (value) => {
        if (!controller.signal.aborted)
          setState({ key: version, kind: "ready", value });
      },
      (error) => {
        if (!controller.signal.aborted)
          setState({ key: version, kind: "error", error });
      },
    );
    return () => controller.abort();
  }, [load, version]);
  return {
    state:
      state.key === version
        ? state
        : { key: version, kind: "loading" as const },
    reload,
  };
}

type Scope = { classId?: string; learnerId?: string; school?: string };
function href(
  id: "SA1" | "SA2" | "SA3" | "T1" | "T2" | "T3",
  scope: Scope = {},
) {
  const path = id.startsWith("SA")
    ? "/admin/school/launch/"
    : "/teacher/launch/";
  const q = new URLSearchParams();
  for (const [name, value] of Object.entries(scope))
    if (value) q.set(name, value);
  return path + id.toLowerCase() + (q.size ? "?" + q : "");
}
function Card({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="card">
      <h2>{title}</h2>
      {children}
    </section>
  );
}
function Load() {
  return <p role="status">Loading current records…</p>;
}
function Notice({ children }: { children: React.ReactNode }) {
  return (
    <p className="notice" role="status">
      {children}
    </p>
  );
}
function Problem({ error, retry }: { error: unknown; retry: () => void }) {
  const e =
    error instanceof TeachingServiceError
      ? error
      : new TeachingServiceError(
          "error",
          "The service could not be reached. Try again.",
        );
  return (
    <div className="notice warn" role="status">
      <p>{e.message}</p>
      {e.type === "signin" ? (
        <a className="secondary" href="/signin">
          Sign in
        </a>
      ) : (
        <button type="button" className="secondary" onClick={retry}>
          Refresh
        </button>
      )}
    </div>
  );
}
function Invitation({ teacher, token }: { teacher: boolean; token: string }) {
  const qs = new URLSearchParams({ token });
  return (
    <Card title="Review the invitation">
      <p>
        Use the account matching the address in your{" "}
        {teacher ? "teaching" : "school administrator"} invitation. The
        invitation page shows the issuing organization, intended role and
        current link status.
      </p>
      <a
        className="primary"
        referrerPolicy="no-referrer"
        href={"/accept-invite?" + qs}
      >
        Open invitation securely
      </a>
    </Card>
  );
}
function NoAssignment({ teacher }: { teacher: boolean }) {
  return (
    <Card
      title={teacher ? "No assigned sections yet" : "No school assignment yet"}
    >
      <p>
        {teacher
          ? "Ask your school administrator to publish your teaching assignment and class roster."
          : "Ask your district administrator to check your campus assignment."}
      </p>
      <p>
        If you received an invitation, open its original email link using the
        invited account. The issuer can replace an expired or revoked link.
      </p>
    </Card>
  );
}
// Retry the same command after a network error. Changing the intent starts a different operation.
function useCommand(onSuccess: () => void) {
  const [pending, setPending] = React.useState(false),
    [message, setMessage] = React.useState("");
  const working = React.useRef(false),
    active = React.useRef(false);
  const last = React.useRef<{ intent: string; key: string } | null>(null);
  React.useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  async function run(
    intent: string,
    command: (key: string) => Promise<void>,
    success: string,
  ) {
    if (working.current) return;
    working.current = true;
    setPending(true);
    setMessage("");
    try {
      if (last.current?.intent !== intent)
        last.current = { intent, key: crypto.randomUUID() };
      await command(last.current.key);
      last.current = null;
      if (active.current) {
        setMessage(success);
        onSuccess();
      }
    } catch (error) {
      if (active.current)
        setMessage(
          error instanceof TeachingServiceError
            ? error.message
            : "The update could not be verified. Retry the same action.",
        );
    } finally {
      working.current = false;
      if (active.current) setPending(false);
    }
  }
  return { pending, message, run };
}
function CampusWorkspace({
  campus,
  api,
}: {
  campus: Campus;
  api: TeacherSetupGateway;
}) {
  const read = React.useCallback(
    (signal: AbortSignal) => api.schoolSetup(campus.id, signal),
    [api, campus.id],
  );
  const { state, reload } = useRead(campus.id, read);
  const [reviewed, setReviewed] = React.useState(false);
  const cmd = useCommand(reload);
  const receipt = state.kind === "ready" ? state.value : null;
  return (
    <Card title={campus.name}>
      {state.kind === "loading" ? (
        <Load />
      ) : receipt ? (
        <>
          <dl>
            <dt>Academic term</dt>
            <dd>{receipt.terms}</dd>
            <dt>Roster source</dt>
            <dd>{receipt.rosterSource}</dd>
          </dl>
          {receipt.confirmed ? (
            <Notice>School setup confirmed.</Notice>
          ) : (
            <>
              <label className="check">
                <input
                  type="checkbox"
                  checked={reviewed}
                  onChange={(e) => setReviewed(e.target.checked)}
                />
                I reviewed the school terms, assigned school and roster source.
              </label>
              <button
                type="button"
                disabled={!reviewed || cmd.pending}
                className="primary"
                onClick={() =>
                  void cmd.run(
                    receipt.revision,
                    (k) => api.confirmSchool(campus.id, receipt.revision, k),
                    "School setup receipt recorded.",
                  )
                }
              >
                Confirm school setup
              </button>
            </>
          )}
        </>
      ) : state.kind === "error" ? (
        <Problem error={state.error} retry={reload} />
      ) : null}
      {cmd.message && <Notice>{cmd.message}</Notice>}
      <div className="actions">
        <a className="primary" href={href("SA2", { school: campus.id })}>
          Open teacher provisioning
        </a>
        <a className="secondary" href={href("SA3", { school: campus.id })}>
          Review roster
        </a>
      </div>
    </Card>
  );
}
function SchoolEntry({
  api,
  requested,
}: {
  api: TeacherSetupGateway;
  requested?: string;
}) {
  const load = React.useCallback((s: AbortSignal) => api.campuses(s), [api]);
  const { state, reload } = useRead("assigned-schools", load);
  const [chosen, setChosen] = React.useState(requested ?? "");
  if (state.kind === "loading") return <Load />;
  if (state.kind === "error")
    return <Problem error={state.error} retry={reload} />;
  const campuses = state.value;
  if (!campuses.length) return <NoAssignment teacher={false} />;
  const campus =
    campuses.find((v) => v.id === chosen) ||
    (!chosen && campuses.length === 1 ? campuses[0] : null);
  return (
    <>
      <Card title="School assignment">
        <label className="field">
          Assigned school
          <select
            value={campus?.id ?? ""}
            onChange={(e) => setChosen(e.target.value)}
          >
            <option value="">Select a school</option>
            {campuses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        {chosen && !campus && (
          <Notice>
            The selected school is outside your current assignments.
          </Notice>
        )}
      </Card>
      {campus && <CampusWorkspace key={campus.id} campus={campus} api={api} />}
    </>
  );
}
function EditableSetup({
  snap,
  section,
  api,
  reload,
}: {
  snap: Readback;
  section: Section;
  api: TeacherSetupGateway;
  reload: () => void;
}) {
  const [label, setLabel] = React.useState(snap.label || section.name),
    [window, setWindow] = React.useState<ClassWindow>(snap.window);
  const [reason, setReason] = React.useState<Discrepancy>("missing_enrollment");
  const cmd = useCommand(reload);
  return (
    <>
      <Card title="Class setup">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void cmd.run(
              JSON.stringify([snap.preferenceRevision, label, window]),
              (key) => api.savePreferences(snap, label, window, key),
              "Class preferences saved.",
            );
          }}
        >
          <label className="field">
            Display name for my teaching workspace
            <input
              maxLength={60}
              required
              value={label}
              onChange={(e) => setLabel(e.target.value)}
            />
          </label>
          <label className="field">
            Preferred discovery-start window
            <select
              value={window}
              onChange={(e) => setWindow(e.target.value as ClassWindow)}
            >
              {windows.map((w) => (
                <option
                  key={w}
                  disabled={
                    w !== "School schedule" && !snap.scheduledWindows[w]
                  }
                >
                  {w}
                </option>
              ))}
            </select>
          </label>
          <p className="sub">
            Only you see these preferences. Your school controls membership and
            discovery permissions.
          </p>
          <button
            className="primary"
            type="submit"
            disabled={cmd.pending || !label.trim()}
          >
            Save class setup
          </button>
        </form>
      </Card>
      <Card title="School roster review">
        {snap.openIssue ? (
          <Notice>
            Roster review is open with{" "}
            {snap.reviewerName ?? "the school administrator"}. Recheck the class
            after the school resolves the discrepancy.
          </Notice>
        ) : (
          <details>
            <summary>Something on my roster is wrong</summary>
            <label className="field">
              What needs school review?
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value as Discrepancy)}
              >
                <option value="missing_enrollment">
                  Expected learner missing
                </option>
                <option value="extra_enrollment">
                  Unrecognized learner listed
                </option>
                <option value="assignment_mismatch">
                  Incorrect teacher or section
                </option>
              </select>
            </label>
            <p>
              Send to {snap.reviewerName ?? "the assigned school administrator"}
              .
            </p>
            <button
              className="secondary"
              type="button"
              disabled={cmd.pending}
              onClick={() =>
                void cmd.run(
                  JSON.stringify([snap.revision, reason]),
                  (k) => api.reportDiscrepancy(snap, reason, k),
                  "Roster discrepancy sent to the school.",
                )
              }
            >
              Report roster mismatch
            </button>
          </details>
        )}
      </Card>
      {cmd.message && <Notice>{cmd.message}</Notice>}
    </>
  );
}
function Roster({
  section,
  snap,
  requested,
}: {
  section: Section;
  snap: Readback | null;
  requested?: string;
}) {
  const [checked, setChecked] = React.useState(false);
  const ok = snap?.status === "verified" && !snap.openIssue;
  return (
    <Card title={"Check " + (snap?.label || section.name)}>
      <p>
        {section.learners.length} learner
        {section.learners.length === 1 ? "" : "s"} visible through your class
        assignment.
      </p>
      <div className="tableWrap">
        <table>
          <thead>
            <tr>
              <th scope="col">Learner</th>
              <th scope="col">Class membership</th>
            </tr>
          </thead>
          <tbody>
            {section.learners.map((l) => (
              <tr key={l.id}>
                <th scope="row">{l.name}</th>
                <td>Assigned</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {ok ? (
        <>
          <label className="check">
            <input
              type="checkbox"
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
            />
            I can see the expected class and learner assignments.
          </label>
          {checked && (
            <a
              className="primary"
              href={href("T3", { classId: section.id, learnerId: requested })}
            >
              Check learner setup
            </a>
          )}
        </>
      ) : (
        <Notice>
          {snap?.openIssue
            ? "Recheck the roster after the open school review."
            : "The school has not yet verified that its published roster matches your class."}
        </Notice>
      )}
      <Link href="/teacher/students" className="secondary">
        Open my current roster
      </Link>
    </Card>
  );
}
function Cohort({
  section,
  t3,
  requested,
  api,
}: {
  section: Section;
  t3: boolean;
  requested?: string;
  api: TeacherSetupGateway;
}) {
  const load = React.useCallback(
    (s: AbortSignal) => api.readiness(section.id, s),
    [api, section.id],
  );
  const { state, reload } = useRead(section.id, load);
  const [learnerId, setLearnerId] = React.useState(requested ?? "");
  const selected =
    section.learners.find((l) => l.id === learnerId) ??
    (!learnerId && section.learners.length === 1 ? section.learners[0] : null);
  if (state.kind === "loading") return <Load />;
  if (
    state.kind === "error" &&
    state.error instanceof TeachingServiceError &&
    (state.error.type === "denied" || state.error.type === "signin")
  )
    return <Problem error={state.error} retry={reload} />;
  const snapshot = state.kind === "ready" ? state.value : null;
  return (
    <>
      {state.kind === "error" && (
        <div className="card">
          <h2>Class verification unavailable</h2>
          <Problem error={state.error} retry={reload} />
        </div>
      )}
      {!t3 ? (
        <>
          {snapshot && (
            <EditableSetup
              key={snapshot.preferenceRevision + ":" + snapshot.revision}
              snap={snapshot}
              section={section}
              api={api}
              reload={reload}
            />
          )}
          <Roster
            key={snapshot?.revision ?? "pending"}
            section={section}
            snap={snapshot}
            requested={selected?.id}
          />
        </>
      ) : (
        <>
          <Card title={section.name}>
            <label className="field">
              Assigned learner
              <select
                value={selected?.id ?? ""}
                onChange={(e) => setLearnerId(e.target.value)}
              >
                <option value="">Select an assigned learner</option>
                {section.learners.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </label>
            {learnerId && !selected && (
              <Notice>This learner is outside the current class roster.</Notice>
            )}
            <a className="secondary" href={href("T2", { classId: section.id })}>
              Check my class
            </a>
          </Card>
          {selected && (
            <LearnerSetup
              key={selected.id}
              id={selected.id}
              name={selected.name}
              api={api}
              snap={snapshot}
            />
          )}
        </>
      )}
    </>
  );
}
function learnerLink(screen: "INV1" | "ST1", id: string) {
  const q = new URLSearchParams({ screen, source: "district", learnerId: id });
  if (screen === "INV1") q.set("subview", "guardian-request");
  return "/adult-workspace?" + q;
}
function LearnerSetup({
  id,
  name,
  snap,
  api,
}: {
  id: string;
  name: string;
  snap: Readback | null;
  api: TeacherSetupGateway;
}) {
  const load = React.useCallback(
    (s: AbortSignal) => api.stage(id, s),
    [api, id],
  );
  const { state, reload } = useRead(id, load);
  if (state.kind === "loading") return <Load />;
  if (state.kind === "error")
    return <Problem error={state.error} retry={reload} />;
  if (!state.value)
    return (
      <Notice>
        Individual setup records are unavailable for this assignment.
      </Notice>
    );
  const auth = snap?.learners.find((l) => l.learnerId === id);
  const eligible =
    auth &&
    snap?.status === "verified" &&
    !snap.openIssue &&
    auth.consent === "verified" &&
    auth.preparation === "verified" &&
    (auth.discovery === "eligible" || auth.discovery === "started");
  const labels = {
    unknown: "Awaiting receipt",
    pending: "Pending",
    verified: "Verified",
  };
  const policy = auth?.parentPolicy ?? "unknown";
  return (
    <div className="grid">
      <Card title={"Learner setup · " + name}>
        <dl>
          <dt>Collection authority / consent</dt>
          <dd>{labels[auth?.consent ?? "unknown"]}</dd>
          <dt>Pre-learner preparation</dt>
          <dd>{labels[auth?.preparation ?? "unknown"]}</dd>
          <dt>Recorded assessment stage</dt>
          <dd>{state.value.current.replace(/_/g, " ")}</dd>
        </dl>
        <h3>Parent invitation</h3>
        {policy === "disabled" ? (
          <Notice>
            Teacher invitations to parents are disabled by district policy.
            Contact your district family liaison.
          </Notice>
        ) : policy === "unknown" ? (
          <p>
            The district has not supplied a verified invitation policy for this
            learner.
          </p>
        ) : !auth?.canRequestGuardian ||
          snap?.status !== "verified" ||
          snap.openIssue ? (
          <p>
            The school must verify this learner’s contact and your permission to
            request a connection.
          </p>
        ) : (
          <a className="secondary" href={learnerLink("INV1", id)}>
            {policy === "review"
              ? "Request district review"
              : "Request a verified parent connection"}
          </a>
        )}
        <div className="actions">
          <a
            className="secondary"
            href={
              "/discovery-preparation/" +
              encodeURIComponent(id) +
              "?source=district"
            }
          >
            Review preparation and required records
          </a>
          {(!auth || auth.canManageSupport) && (
            <a className="secondary" href={learnerLink("ST1", id)}>
              Review in-school support team
            </a>
          )}
        </div>
      </Card>
      <Card title="Learner handoff">
        <Notice>
          {eligible
            ? auth.discovery === "started"
              ? "Discovery start recorded."
              : "Ready to start discovery."
            : "Discovery readiness has not been confirmed."}
        </Notice>
        {eligible && (
          <a
            className="primary"
            href={
              "/discovery/" +
              encodeURIComponent(id) +
              "?" +
              new URLSearchParams({
                returnTo: href("T3", { classId: snap!.classId, learnerId: id }),
                ...(auth.discovery === "started" ? { resume: "1" } : {}),
              })
            }
          >
            {auth.discovery === "started"
              ? "Open discovery"
              : "Start discovery"}
          </a>
        )}
        <p>
          After discovery, a verified parent or assigned teacher reviews the
          learner’s results before the profile guides personalized instruction.
        </p>
        {auth?.canReviewProfile && (
          <a href={"/profile-review/" + encodeURIComponent(id)}>
            Review discovery results
          </a>
        )}
      </Card>
    </div>
  );
}
function TeachingEntry({
  api,
  screen,
  requested,
  learner,
}: {
  api: TeacherSetupGateway;
  screen: "T1" | "T2" | "T3";
  requested?: string;
  learner?: string;
}) {
  const load = React.useCallback((s: AbortSignal) => api.sections(s), [api]);
  const { state, reload } = useRead("teacher-roster", load);
  const [id, setId] = React.useState(requested ?? "");
  if (state.kind === "loading") return <Load />;
  if (state.kind === "error")
    return <Problem error={state.error} retry={reload} />;
  const sections = state.value;
  if (!sections.length) return <NoAssignment teacher />;
  const selected =
    sections.find((s) => s.id === id) ??
    (!id && sections.length === 1 ? sections[0] : null);
  if (screen === "T1")
    return (
      <Card title="Your teaching workspace">
        <p>
          Your signed-in account has a classroom assignment. Open your roster to
          review the section and check the learners who appear there.
        </p>
        <a className="primary" href={href("T2", { classId: selected?.id })}>
          Check my class
        </a>
      </Card>
    );
  return (
    <>
      <Card title="Teaching assignment">
        <label className="field">
          Assigned section
          <select
            value={selected?.id ?? ""}
            onChange={(e) => setId(e.target.value)}
          >
            <option value="">Select a section</option>
            {sections.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        {id && !selected && (
          <Notice>
            This section is outside your current teaching assignments.
          </Notice>
        )}
      </Card>
      {selected && (
        <Cohort
          key={selected.id + screen}
          section={selected}
          requested={learner}
          t3={screen === "T3"}
          api={api}
        />
      )}
    </>
  );
}
export function TeacherSetup({
  screen,
  gateway = defaultTeachingGateway,
  invitationToken,
  schoolId,
  classId,
  learnerId,
}: TeacherSetupProps) {
  if (invitationToken && (screen === "T1" || screen === "SA1"))
    return <Invitation teacher={screen === "T1"} token={invitationToken} />;
  if (screen === "SA1")
    return <SchoolEntry key={schoolId} api={gateway} requested={schoolId} />;
  return (
    <TeachingEntry
      key={JSON.stringify([screen, classId, learnerId])}
      api={gateway}
      screen={screen}
      requested={classId}
      learner={learnerId}
    />
  );
}
