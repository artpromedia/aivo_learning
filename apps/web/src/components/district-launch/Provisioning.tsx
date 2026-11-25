"use client";

import * as React from "react";
import Link from "next/link";
import { liveProvisioning } from "./ProvisioningApi";
import {
  parseStaffCsv,
  schoolKey,
  schoolRole,
  usablePreview,
  validateStaffRows,
} from "./ProvisioningModel";
import type {
  BatchPreview,
  CheckedRoster,
  CsvRow,
  DirectoryScope,
  Invitation,
  ProvisioningGateway,
  ProvisioningScreen,
  Receipt,
  School,
  SyncResult,
} from "./ProvisioningModel";

type Props = {
  screen: ProvisioningScreen;
  scopeId?: string | null;
  gateway?: ProvisioningGateway;
};
type Resources = { api: ProvisioningGateway; scope: DirectoryScope };
const message = (cause: unknown) =>
  cause instanceof Error
    ? cause.message
    : "The service did not confirm this request.";
const schoolUrl = (scope: string, page: string) =>
  "/admin/school/" + page + "?school=" + encodeURIComponent(scope);
const when = (value: string | null) =>
  value && Number.isFinite(Date.parse(value))
    ? new Date(value).toLocaleString()
    : "Unavailable";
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
function useRead<T>(read: () => Promise<T>) {
  const [version, setVersion] = React.useState(0);
  const [state, setState] = React.useState<{
    loading: boolean;
    data?: T;
    error?: string;
  }>({ loading: true });
  const lastRead = React.useRef<typeof read | null>(null);
  React.useEffect(() => {
    let current = true;
    const refreshSame = lastRead.current === read;
    lastRead.current = read;
    setState((previous) =>
      refreshSame && previous.data !== undefined
        ? { loading: true, data: previous.data }
        : { loading: true },
    );
    read().then(
      (data) => {
        if (current) setState({ loading: false, data });
      },
      (cause) => {
        if (current) setState({ loading: false, error: message(cause) });
      },
    );
    return () => {
      current = false;
    };
  }, [read, version]);
  return { ...state, refresh: () => setVersion((v) => v + 1) };
}
function Read<T>({
  value,
  children,
}: {
  value: { loading: boolean; data?: T; error?: string; refresh: () => void };
  children: (data: T) => React.ReactNode;
}) {
  if (value.loading && value.data === undefined)
    return <p role="status">Loading…</p>;
  if (value.error || value.data === undefined)
    return (
      <div className="notice warn" role="alert">
        {value.error || "This information is unavailable."}{" "}
        <button type="button" onClick={value.refresh}>
          Retry
        </button>
      </div>
    );
  return <>{children(value.data)}</>;
}
function useWrite() {
  const guard = React.useRef(false),
    alive = React.useRef(true);
  React.useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const [busy, setBusy] = React.useState(false),
    [error, setError] = React.useState(""),
    [receipt, setReceipt] = React.useState<Receipt>();
  async function run<T>(
    action: () => Promise<T>,
    success: (result: T) => void,
  ) {
    if (guard.current) return;
    guard.current = true;
    setBusy(true);
    setError("");
    setReceipt(undefined);
    try {
      const result = await action();
      if (alive.current) success(result);
    } catch (cause) {
      if (alive.current) setError(message(cause));
    } finally {
      guard.current = false;
      if (alive.current) setBusy(false);
    }
  }
  return { busy, run, error, receipt, setReceipt };
}
function Outcome({ task }: { task: ReturnType<typeof useWrite> }) {
  return (
    <>
      {task.error && (
        <p className="notice err" role="alert">
          {task.error}
        </p>
      )}
      {task.receipt && (
        <p className="notice" role="status">
          {task.receipt.description} <small>Reference {task.receipt.id}</small>
        </p>
      )}
    </>
  );
}
function Pager({
  page,
  size,
  total,
  onChange,
}: {
  page: number;
  size: number;
  total: number;
  onChange: (page: number) => void;
}) {
  if (total <= size && page === 1) return null;
  return (
    <div className="actions">
      <button
        type="button"
        disabled={page === 1}
        onClick={() => onChange(page - 1)}
      >
        Previous page
      </button>
      <span>
        Page {page} of {Math.max(1, Math.ceil(total / size))}
      </span>
      <button
        type="button"
        disabled={page * size >= total}
        onClick={() => onChange(page + 1)}
      >
        Next page
      </button>
    </div>
  );
}
function DirectoryInvites({
  scope,
  api,
  revision,
  schoolInvites,
  onChange,
}: {
  revision: number;
  schoolInvites?: Invitation[];
  onChange: () => void;
} & Resources) {
  const [page, setPage] = React.useState(1),
    [confirm, setConfirm] = React.useState<string>(),
    task = useWrite();
  const read = useRead(
    React.useCallback(() => {
      if (schoolInvites)
        return Promise.resolve({
          rows: schoolInvites,
          total: schoolInvites.length,
          pageSize: Math.max(1, schoolInvites.length),
        });
      return api.invitations(scope, page);
    }, [api, scope, page, schoolInvites, revision]),
  );
  const act = (row: Invitation, kind: "resend" | "revoke") => {
    void task.run(
      () => api.invitationAction(scope, row, kind, crypto.randomUUID()),
      (value) => {
        setConfirm(undefined);
        task.setReceipt(value);
        onChange();
      },
    );
  };
  return (
    <Card
      title={
        schoolRole(scope.screen)
          ? "Invitations in my school"
          : scope.screen === "DA4"
            ? "School administrator invitations"
            : "Invitations"
      }
    >
      <Read value={read}>
        {(data) => (
          <>
            {data.rows.length ? (
              <div className="tableWrap">
                <table>
                  <thead>
                    <tr>
                      {[
                        "Recipient",
                        "Role and scope",
                        "Status",
                        "Expires",
                        "Actions",
                      ].map((h) => (
                        <th key={h} scope="col">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.rows.map((row) => {
                      const closed = [
                        "accepted",
                        "revoked",
                        "declined",
                      ].includes(row.status);
                      return (
                        <tr key={row.id}>
                          <td>{row.email}</td>
                          <td>
                            {row.role.toLowerCase().replaceAll("_", " ")} ·{" "}
                            {row.school}
                          </td>
                          <td>{row.status.replaceAll("_", " ")}</td>
                          <td>{when(row.expiresAt)}</td>
                          <td>
                            {closed ? (
                              "Closed"
                            ) : confirm === row.id ? (
                              <div className="actions">
                                <span>Revoke this invitation?</span>
                                <button
                                  type="button"
                                  disabled={task.busy}
                                  onClick={() => act(row, "revoke")}
                                >
                                  Confirm revoke
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirm(undefined)}
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <div className="actions">
                                <button
                                  type="button"
                                  disabled={task.busy}
                                  onClick={() => act(row, "resend")}
                                >
                                  Resend
                                </button>
                                <button
                                  type="button"
                                  disabled={task.busy}
                                  onClick={() => setConfirm(row.id)}
                                >
                                  Revoke
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <p>No invitations in this view.</p>
            )}
            <Pager
              page={page}
              size={data.pageSize}
              total={data.total}
              onChange={setPage}
            />
          </>
        )}
      </Read>
      <Outcome task={task} />
    </Card>
  );
}

function Single({
  api,
  scope,
  schools,
  onChanged,
}: { schools: School[]; onChanged: () => void } & Resources) {
  const district = scope.screen === "DA4";
  const [name, setName] = React.useState(""),
    [email, setEmail] = React.useState(""),
    [selected, setSelected] = React.useState(schools[0]?.id || "");
  const [newSchool, setNewSchool] = React.useState(""),
    [added, setAdded] = React.useState<School[]>([]);
  const task = useWrite(),
    schoolTask = useWrite(),
    key = React.useRef<{ fingerprint: string; id: string } | undefined>(
      undefined,
    );
  const available = [
    ...new Map([...schools, ...added].map((s) => [s.id, s])).values(),
  ];
  const selectId = available.some((s) => s.id === selected)
    ? selected
    : available[0]?.id || "";
  return (
    <>
      {district && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void schoolTask.run(
              () => api.createSchool(newSchool.trim()),
              (s) => {
                setAdded((a) => [...a, s]);
                setSelected(s.id);
                setNewSchool("");
                onChanged();
                schoolTask.setReceipt({
                  id: s.id,
                  description:
                    "School created. Invite its administrator below.",
                });
              },
            );
          }}
        >
          <label className="field">
            New school name
            <input
              value={newSchool}
              required
              maxLength={200}
              onChange={(e) => setNewSchool(e.target.value)}
            />
          </label>
          <button type="submit" disabled={schoolTask.busy || !newSchool.trim()}>
            Add school
          </button>
          <Outcome task={schoolTask} />
        </form>
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const person = {
            name: name.trim(),
            email: email.trim().toLowerCase(),
            schoolId: selectId,
          };
          const fingerprint = JSON.stringify(person);
          if (key.current?.fingerprint !== fingerprint)
            key.current = { fingerprint, id: crypto.randomUUID() };
          const currentKey = key.current.id;
          void task.run(
            () => api.invite(scope, person, currentKey),
            (r) => {
              setName("");
              setEmail("");
              key.current = undefined;
              task.setReceipt(r);
              onChanged();
            },
          );
        }}
      >
        <div className="fields">
          <label className="field">
            {district ? "School administrator name" : "Teacher name"}
            <input
              required
              value={name}
              maxLength={200}
              autoComplete="off"
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label className="field">
            School email
            <input
              required
              type="email"
              value={email}
              maxLength={254}
              autoComplete="off"
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label className="field">
            Assigned school
            <select
              required
              value={selectId}
              disabled={!district || !available.length}
              onChange={(e) => setSelected(e.target.value)}
            >
              {!available.length && (
                <option value="">Add a school first</option>
              )}
              {available.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <button
          type="submit"
          className="primary"
          disabled={!selectId || !name.trim() || !email.trim() || task.busy}
        >
          {task.busy
            ? "Recording invitation…"
            : district
              ? "Invite school administrator"
              : "Invite teacher"}
        </button>
      </form>
      <Outcome task={task} />
    </>
  );
}

function Bulk({
  api,
  scope,
  schools,
  onChanged,
}: { schools: School[]; onChanged: () => void } & Resources) {
  const [text, setText] = React.useState("name,email,school_code\n"),
    [rows, setRows] = React.useState<CsvRow[]>([]),
    [error, setError] = React.useState("");
  const [preview, setPreview] = React.useState<BatchPreview>(),
    [committed, setCommitted] = React.useState(false);
  const task = useWrite(),
    key = React.useRef(""),
    changes = React.useRef(0);
  const errors = React.useMemo(
    () => validateStaffRows(rows, schools),
    [rows, schools],
  );
  function invalidate() {
    changes.current++;
    setPreview(undefined);
    setCommitted(false);
    setError("");
  }
  function parse() {
    invalidate();
    try {
      setRows(parseStaffCsv(text));
    } catch (cause) {
      setRows([]);
      setError(message(cause));
    }
  }
  function edit(
    index: number,
    field: "name" | "email" | "school_code",
    value: string,
  ) {
    invalidate();
    const next = rows.map((r, i) =>
      i === index ? { ...r, [field]: value } : r,
    );
    setRows(next);
    const quote = (v: string) => '"' + v.replaceAll('"', '""') + '"';
    setText(
      "name,email,school_code\n" +
        next
          .map((r) => [r.name, r.email, r.school_code].map(quote).join(","))
          .join("\n"),
    );
  }
  const ready = Boolean(
    preview &&
      usablePreview(
        preview,
        rows.map((r) => r.line),
      ) &&
      !committed,
  );
  return (
    <div>
      <label className="field">
        CSV contents
        <textarea
          rows={5}
          value={text}
          onChange={(e) => {
            invalidate();
            setRows([]);
            setText(e.target.value);
          }}
        />
      </label>
      <p>
        Use one row per person and assigned school. The school code or ID must
        match this list.
      </p>
      <details>
        <summary>Authorized school codes</summary>
        <ul>
          {schools.map((s) => (
            <li key={s.id}>
              {s.name} · {schoolKey(s)}
            </li>
          ))}
        </ul>
      </details>
      {api.exampleCsv && (
        <button
          type="button"
          disabled={task.busy}
          onClick={() => {
            invalidate();
            setRows([]);
            setText(api.exampleCsv!);
          }}
        >
          Load sample with errors
        </button>
      )}
      <a
        href="data:text/csv;charset=utf-8,name%2Cemail%2Cschool_code%0A"
        download="aivo-staff-template.csv"
      >
        Download blank CSV template
      </a>
      <button type="button" onClick={parse} disabled={task.busy}>
        Validate CSV
      </button>
      {error && <p role="alert">{error}</p>}
      {!!rows.length && (
        <>
          <div className="tableWrap">
            <table>
              <caption>Row validation</caption>
              <thead>
                <tr>
                  {["Line", "Name", "Email", "School", "Result"].map((h) => (
                    <th key={h} scope="col">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, i) => (
                  <tr key={row.line}>
                    <th scope="row">{row.line}</th>
                    {(["name", "email", "school_code"] as const).map(
                      (field) => (
                        <td key={field}>
                          <input
                            aria-label={`Line ${row.line} ${field}`}
                            value={row[field]}
                            disabled={task.busy}
                            onChange={(event) =>
                              edit(i, field, event.target.value)
                            }
                          />
                        </td>
                      ),
                    )}
                    <td>{errors[i].join(" ") || "Valid locally"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="actions">
            <button
              type="button"
              disabled={task.busy || committed || errors.some((x) => x.length)}
              onClick={() => {
                const sequence = changes.current;
                setPreview(undefined);
                void task.run(
                  () => api.previewBatch(scope, rows, schools),
                  (p) => {
                    if (sequence === changes.current) {
                      setPreview(p);
                      key.current = crypto.randomUUID();
                    }
                  },
                );
              }}
            >
              Check corrected rows with server
            </button>
            <button
              type="button"
              className="primary"
              disabled={!ready || task.busy}
              onClick={() => {
                if (
                  !preview ||
                  !usablePreview(
                    preview,
                    rows.map((r) => r.line),
                  )
                ) {
                  setError(
                    "The server check expired. Validate the rows again.",
                  );
                  return;
                }
                void task.run(
                  () => api.commitBatch(scope, preview, key.current),
                  (r) => {
                    task.setReceipt(r);
                    setCommitted(true);
                    onChanged();
                  },
                );
              }}
            >
              Commit {rows.length}{" "}
              {scope.screen === "DA4" ? "school administrator" : "teacher"}{" "}
              {rows.length === 1 ? "invitation" : "invitations"}
            </button>
          </div>
        </>
      )}
      {preview && (
        <p role="status">
          {preview.issues.join(" ") ||
            (ready
              ? "Ready for import through " + when(preview.expiresAt) + "."
              : committed
                ? "Import submitted."
                : "This receipt cannot authorize these rows. Recheck them.")}
        </p>
      )}
      <Outcome task={task} />
    </div>
  );
}
function Sync({ scope, api }: Resources) {
  const [run, setRun] = React.useState<SyncResult>(),
    task = useWrite(),
    key = React.useRef("");
  const path =
    scope.screen === "SA2"
      ? schoolUrl(scope.scopeId, "integrations")
      : "/admin/district/integrations";
  const sync = api.sync;
  return (
    <div>
      <p>Review identity and school mappings before publishing assignments.</p>
      {sync ? (
        <>
          <p aria-live="polite">
            {run ? `Sync ${run.status}: ${run.detail}` : "No run selected."}
          </p>
          <div className="actions">
            {(!run || run.status === "failed") && (
              <button
                type="button"
                disabled={task.busy}
                onClick={() => {
                  if (!key.current || run?.status === "failed")
                    key.current = crypto.randomUUID();
                  void task.run(() => sync.start(scope, key.current), setRun);
                }}
              >
                {run ? "Retry sync" : "Start preview sync"}
              </button>
            )}
            {run && run.status !== "published" && (
              <button
                type="button"
                disabled={task.busy}
                onClick={() => {
                  void task.run(() => sync.status(scope, run.id), setRun);
                }}
              >
                Refresh sync status
              </button>
            )}
            {run?.status === "reviewed" && (
              <button
                type="button"
                className="primary"
                disabled={task.busy}
                onClick={() => {
                  void task.run(
                    () => sync.publish(scope, run.id, key.current),
                    setRun,
                  );
                }}
              >
                Publish reviewed assignments
              </button>
            )}
          </div>
        </>
      ) : (
        <p>
          The integration console shows connection status and mapping history.
          Publishing a scoped staff preview here requires the roster review
          service.
        </p>
      )}
      <a href={path}>
        Open {scope.screen === "SA2" ? "school" : "district"} integrations
      </a>
      <Outcome task={task} />
    </div>
  );
}
function StaffForm({
  scope,
  api,
  schools,
  onChanged,
}: { schools: School[]; onChanged: () => void } & Resources) {
  const [tab, setTab] = React.useState<"single" | "csv" | "sync">("single");
  return (
    <Card
      title={
        scope.screen === "DA4"
          ? "Provision school administrators"
          : "Provision teachers"
      }
    >
      <div className="tabs" role="group" aria-label="Provisioning method">
        {(["single", "csv", "sync"] as const).map((v, i) => (
          <button
            type="button"
            key={v}
            className="tab"
            aria-pressed={tab === v}
            onClick={() => setTab(v)}
          >
            {["One at a time", "CSV import", "Roster sync"][i]}
          </button>
        ))}
      </div>
      {tab === "single" ? (
        <Single
          api={api}
          scope={scope}
          schools={schools}
          onChanged={onChanged}
        />
      ) : tab === "csv" ? (
        <Bulk api={api} scope={scope} schools={schools} onChanged={onChanged} />
      ) : (
        <Sync api={api} scope={scope} />
      )}
    </Card>
  );
}

function Capacity({ scope, api }: Resources) {
  const [page, setPage] = React.useState(1),
    [revision, setRevision] = React.useState(0);
  const license = useRead(React.useCallback(() => api.license(), [api]));
  const staff = useRead(
    React.useCallback(() => api.districtStaff(page), [api, page]),
  );
  return (
    <>
      <div className="grid">
        <Card title="Licensed capacity">
          <Read value={license}>
            {(v) => {
              const finite = v.total !== null && v.total > 0 && v.used !== null;
              return (
                <>
                  <strong className="metric">
                    {v.used === null ? "Unavailable" : v.used.toLocaleString()}{" "}
                    /{" "}
                    {v.total === null
                      ? "Unspecified"
                      : v.total.toLocaleString()}
                  </strong>
                  <p>
                    Seats used / licensed capacity ·{" "}
                    {v.source.replaceAll("_", " ")}. Staff invitations are
                    tracked separately.
                  </p>
                  <p className="status">
                    {v.status}
                    {finite && v.used! >= v.total!
                      ? " · At capacity"
                      : finite && v.used! / v.total! >= 0.9
                        ? " · Near capacity"
                        : ""}
                  </p>
                  {v.ends && <p>Current period ends {when(v.ends)}.</p>}
                </>
              );
            }}
          </Read>
          <Link href="/admin/district/launch/da7">Review license or renewal</Link>
        </Card>
        <Card title="Account administration">
          <p>
            Review each person’s current assignments. Transfer and departure
            require a scoped membership change.
          </p>
          <Link href="/admin/district/launch/da7">
            Review continuity and handover
          </Link>
        </Card>
      </div>
      <Card title="District staff">
        <Read value={staff}>
          {(data) => (
            <>
              {data.rows.length ? (
                <div className="tableWrap">
                  <table>
                    <thead>
                      <tr>
                        <th scope="col">Name</th>
                        <th scope="col">Email</th>
                        <th scope="col">Role</th>
                        <th scope="col">Assigned schools</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.rows.map((r) => (
                        <tr key={r.id}>
                          <td>{r.name}</td>
                          <td>{r.email}</td>
                          <td>{r.role.replaceAll("_", " ")}</td>
                          <td>
                            {r.campuses.join(", ") ||
                              "No school assignment on record"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p>No staff in this view.</p>
              )}
              <Pager
                size={data.pageSize}
                total={data.total}
                page={page}
                onChange={setPage}
              />
            </>
          )}
        </Read>
      </Card>
      <DirectoryInvites
        api={api}
        scope={scope}
        revision={revision}
        onChange={() => setRevision((v) => v + 1)}
      />
    </>
  );
}

function useSetup({ api, scope }: Resources) {
  return useRead(
    React.useCallback(
      () => api.schoolSetup(scope.scopeId),
      [api, scope.scopeId],
    ),
  );
}
function SetupStatus({
  state,
  scope,
}: {
  state: ReturnType<typeof useSetup>;
  scope: string;
}) {
  if (state.data?.confirmed && !state.error) return null;
  return (
    <Card title="School setup">
      <Read value={state}>
        {() => <p>Confirm the school terms before provisioning.</p>}
      </Read>
      <a href={schoolUrl(scope, "launch/sa1")}>Review school setup</a>
    </Card>
  );
}
function Roster({ scope, api }: Resources) {
  const setup = useSetup({ scope, api });
  const read = useRead(
    React.useCallback(() => api.classes(scope.scopeId), [api, scope.scopeId]),
  );
  const issues = useRead(
    React.useCallback(
      () => api.discrepancies(scope.scopeId),
      [api, scope.scopeId],
    ),
  );
  const [chosen, setChosen] = React.useState(""),
    [checked, setChecked] = React.useState<CheckedRoster>(),
    [resolved, setResolved] = React.useState("");
  const task = useWrite(),
    issueTask = useWrite(),
    key = React.useRef("");
  const selected = read.data?.find((r) => r.id === chosen) || read.data?.[0];
  const roster = setup.data?.confirmed ? api.roster : undefined;
  return (
    <>
      <SetupStatus state={setup} scope={scope.scopeId} />
      <Card title="Roster review">
        <Read value={read}>
          {(classes) =>
            classes.length && selected ? (
              <>
                <label className="field">
                  Class section
                  <select
                    value={selected.id}
                    disabled={task.busy}
                    onChange={(e) => {
                      setChosen(e.target.value);
                      setChecked(undefined);
                    }}
                  >
                    {classes.map((r) => (
                      <option value={r.id} key={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </label>
                <p>
                  {selected.name}
                  {selected.grade ? " · Grade " + selected.grade : ""}
                </p>
                <div className="tableWrap">
                  <table>
                    <caption>Current administrative roster</caption>
                    <thead>
                      <tr>
                        <th scope="col">Assignment</th>
                        <th scope="col">Count</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>Class section</td>
                        <td>1</td>
                      </tr>
                      <tr>
                        <td>Learner assignments</td>
                        <td>{selected.learners}</td>
                      </tr>
                      <tr>
                        <td>Instructors and co-teachers</td>
                        <td>{selected.instructors}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                {roster ? (
                  <div className="actions">
                    <button
                      type="button"
                      disabled={task.busy}
                      onClick={() => {
                        setChecked(undefined);
                        void task.run(
                          () => roster.validate(scope.scopeId, selected.id),
                          (v) => {
                            if (
                              v.classId !== selected.id ||
                              !v.token ||
                              !v.revision
                            )
                              throw new Error(
                                "A current class check was not confirmed.",
                              );
                            setChecked(v);
                            key.current = crypto.randomUUID();
                          },
                        );
                      }}
                    >
                      Validate class assignment
                    </button>
                    <button
                      type="button"
                      className="primary"
                      disabled={
                        task.busy || !checked || checked.classId !== selected.id
                      }
                      onClick={() => {
                        if (checked)
                          void task.run(
                            () =>
                              roster.publish(
                                scope.scopeId,
                                checked,
                                key.current,
                              ),
                            (r) => {
                              task.setReceipt(r);
                              setChecked(undefined);
                              read.refresh();
                            },
                          );
                      }}
                    >
                      Publish verified class
                    </button>
                  </div>
                ) : (
                  <p className="notice warn">
                    Teacher-visible readback is unavailable. These counts do not
                    confirm a ready class.
                  </p>
                )}
                {checked && <p role="status">{checked.detail}</p>}
                <Outcome task={task} />
              </>
            ) : (
              <p>No classes are assigned to this school.</p>
            )
          }
        </Read>
        <a href={schoolUrl(scope.scopeId, "launch/sa2")}>Provision teachers</a>
      </Card>
      <Card title="Teacher-reported roster discrepancies">
        <Read value={issues}>
          {(rows) =>
            rows.length ? (
              <ul className="list">
                {rows.map((row) => (
                  <li key={row.id}>
                    <strong>
                      {read.data?.find((c) => c.id === row.classId)?.name ||
                        "Assigned class"}
                    </strong>
                    <p>
                      {row.category.replaceAll("_", " ")} ·{" "}
                      {row.status.replaceAll("_", " ")}
                    </p>
                    {row.readbackRef ? (
                      <>
                        <label className="check">
                          <input
                            type="checkbox"
                            checked={resolved === row.id}
                            onChange={(e) =>
                              setResolved(e.target.checked ? row.id : "")
                            }
                          />
                          I reviewed the reconciled teacher-visible roster
                        </label>
                        <button
                          type="button"
                          disabled={issueTask.busy || resolved !== row.id}
                          onClick={() => {
                            void issueTask.run(
                              () =>
                                api.resolve(
                                  scope.scopeId,
                                  row,
                                  crypto.randomUUID(),
                                ),
                              (r) => {
                                issueTask.setReceipt(r);
                                setResolved("");
                                issues.refresh();
                              },
                            );
                          }}
                        >
                          Return verified roster to teacher
                        </button>
                      </>
                    ) : (
                      <small>
                        Waiting for a teacher-visible reconciliation receipt.
                      </small>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p>No open discrepancies.</p>
            )
          }
        </Read>
        <Outcome task={issueTask} />
      </Card>
    </>
  );
}

function DistrictSchools({ api, scope }: Resources) {
  const [revision, setRevision] = React.useState(0);
  const schools = useRead(React.useCallback(() => api.schools(), [api]));
  return (
    <>
      <Read value={schools}>
        {(rows) => (
          <>
            <StaffForm
              api={api}
              scope={scope}
              schools={rows}
              onChanged={() => {
                setRevision((v) => v + 1);
                schools.refresh();
              }}
            />
            <Card title="Schools in this district">
              {rows.length ? (
                <ul className="list">
                  {rows.map((s) => (
                    <li key={s.id}>
                      {s.name} <small>{schoolKey(s)}</small>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>Your first school will appear here.</p>
              )}
              <button type="button" onClick={schools.refresh}>
                Refresh school list
              </button>
            </Card>
          </>
        )}
      </Read>
      <DirectoryInvites
        api={api}
        scope={scope}
        revision={revision}
        onChange={() => setRevision((v) => v + 1)}
      />
    </>
  );
}
function SchoolTeachers({ api, scope }: Resources) {
  const setup = useSetup({ scope, api });
  const staff = useRead(
    React.useCallback(
      () => api.schoolStaff(scope.scopeId),
      [api, scope.scopeId],
    ),
  );
  return (
    <>
      <Read value={staff}>
        {({ school, invites }) => (
          <>
            <p>Assigned school · {school.name}</p>
            <SetupStatus state={setup} scope={scope.scopeId} />
            {setup.data?.confirmed && (
              <StaffForm
                api={api}
                scope={scope}
                schools={[school]}
                onChanged={staff.refresh}
              />
            )}
            {!setup.data?.confirmed && (
              <a href={schoolUrl(scope.scopeId, "integrations")}>
                View school integration status
              </a>
            )}
            <DirectoryInvites
              api={api}
              scope={scope}
              revision={0}
              schoolInvites={invites}
              onChange={staff.refresh}
            />
          </>
        )}
      </Read>
      <p>
        <a href={schoolUrl(scope.scopeId, "launch/sa3")}>Set up class roster</a>
      </p>
    </>
  );
}

function ProvisioningBody({
  screen,
  scopeId,
  gateway = liveProvisioning,
}: Props) {
  const scope = React.useMemo(
    () => ({ screen, scopeId: scopeId || "" }),
    [screen, scopeId],
  );
  if (!scopeId)
    return (
      <p className="notice warn" role="alert">
        This page requires a verified{" "}
        {schoolRole(screen) ? "school assignment" : "district account"}.
      </p>
    );
  if (screen === "DA4") return <DistrictSchools api={gateway} scope={scope} />;
  if (screen === "DA5") return <Capacity api={gateway} scope={scope} />;
  if (screen === "SA2") return <SchoolTeachers api={gateway} scope={scope} />;
  return <Roster api={gateway} scope={scope} />;
}
export function Provisioning(props: Props) {
  return (
    <ProvisioningBody
      key={JSON.stringify([props.screen, props.scopeId])}
      {...props}
    />
  );
}
