"use client";

import * as React from "react";
import { localTimeZone } from "@/lib/notification-preferences-display";
import type invitationText from "./district-invitation.json";
import {
  districtLaunchHref,
  districtSetupGateway,
  DistrictSetupError,
  milestones,
  policyOptions,
  type CaseAction,
  type Continuity,
  type DistrictInviteView,
  type DistrictLinkScreen,
  type DistrictSetupGateway,
  type HandoffAction,
  type LaunchReadiness,
  type PasswordAction,
  type PolicyValues,
  type Receipt,
  type SettingsView,
  type SetupScreen,
} from "./DistrictSetupContract";

export type {
  DistrictInviteView,
  DistrictSetupGateway,
} from "./DistrictSetupContract";

type InvitationLabels = typeof invitationText.en & { locale: string };

interface Props {
  screen: SetupScreen;
  gateway?: DistrictSetupGateway;
  invite?: DistrictInviteView;
  inviteLabels?: InvitationLabels;
  /** Existing Next server actions, supplied only by the public, server-verified invite route. */
  passwordAction?: PasswordAction;
  signOutAction?: (form: FormData) => Promise<void>;
  screenHref?: (id: DistrictLinkScreen) => string;
}
type Load<T> =
  | { status: "loading" }
  | { status: "ready"; data: T }
  | { status: "error"; error: unknown };
function useRecord<T>(read: (signal: AbortSignal) => Promise<T>) {
  const [attempt, retry] = React.useReducer((n) => n + 1, 0);
  const [record, setRecord] = React.useState<Load<T>>({ status: "loading" });
  React.useEffect(() => {
    const controller = new AbortController();
    setRecord({ status: "loading" });
    void Promise.resolve()
      .then(() => read(controller.signal))
      .then(
        (data) => {
          if (!controller.signal.aborted) setRecord({ status: "ready", data });
        },
        (error) => {
          if (!controller.signal.aborted) setRecord({ status: "error", error });
        },
      );
    return () => controller.abort();
  }, [read, attempt]);
  return { record, retry };
}
function message(error: unknown) {
  if (error instanceof DistrictSetupError) return error.message;
  return "AIVO could not verify the response. Retry or contact your district administrator.";
}
function Panel<T>({
  record,
  retry,
  children,
}: {
  record: Load<T>;
  retry: () => void;
  children: (data: T) => React.ReactNode;
}) {
  if (record.status === "ready") return <>{children(record.data)}</>;
  if (record.status === "loading")
    return (
      <p className="notice" role="status">
        Loading district records…
      </p>
    );
  const status =
    record.error instanceof DistrictSetupError ? record.error.status : null;
  return (
    <section className="card">
      <h2>
        {status === 403 ? "No district access" : "District records unavailable"}
      </h2>
      <p role="alert">{message(record.error)}</p>
      <div className="actions">
        {status === 401 && (
          <a className="primary" href={externalSignIn}>
            District sign-in
          </a>
        )}
        <button type="button" className="secondary" onClick={retry}>
          Try again
        </button>
      </div>
    </section>
  );
}
function useWrite(onCommitted?: (receipt: Receipt) => void, errorText = message) {
  const busy = React.useRef(false);
  const mounted = React.useRef(true);
  const operation = React.useRef<{ draft: string; key: string } | null>(null);
  const [pending, setPending] = React.useState(false);
  const [result, setResult] = React.useState<{
    error: boolean;
    text: string;
  } | null>(null);
  React.useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const run = async (
    draft: string,
    execute: (operationId: string) => Promise<Receipt>,
  ) => {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setResult(null);
    try {
      if (operation.current?.draft !== draft)
        operation.current = { draft, key: crypto.randomUUID() };
      const receipt = await execute(operation.current.key);
      if (!receipt?.id?.trim() || !receipt.state?.trim())
        throw new Error("missing receipt");
      operation.current = null;
      if (mounted.current) {
        setResult({
          error: false,
          text: "Recorded · " + receipt.state + " · receipt " + receipt.id,
        });
        onCommitted?.(receipt);
      }
    } catch (error) {
      if (mounted.current) setResult({ error: true, text: errorText(error) });
    } finally {
      busy.current = false;
      if (mounted.current) setPending(false);
    }
  };
  return {
    run,
    pending,
    notice: result && (
      <p
        className={result.error ? "notice warn" : "notice"}
        role={result.error ? "alert" : "status"}
      >
        {result.text}
      </p>
    ),
  };
}
const externalSignIn = "/signin?returnTo=%2Fadmin%2Fdistrict%2Flaunch%2Fda2";

// The first server render names UTC. Once hydrated, use the recipient’s device zone.
const noZoneEvents = () => () => {};
function InvitationExpiry({ value, locale }: { value: string; locale: string }) {
  const timeZone = React.useSyncExternalStore(noZoneEvents, localTimeZone, () => "UTC");
  const timestamp = Date.parse(value);
  const text = Number.isFinite(timestamp)
    ? new Intl.DateTimeFormat(locale, {
        day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit",
        timeZone, timeZoneName: "short",
      }).format(timestamp)
    : value;
  return <time dateTime={value}>{text}</time>;
}

function inviteError(error: unknown, labels: InvitationLabels) {
  if (!(error instanceof DistrictSetupError)) return labels.unverified;
  switch (error.status) {
    case 401: return labels.signIn;
    case 403: return labels.denied;
    case 409: return labels.changed;
    case 410: return labels.inactive;
    case 502: return labels.unverified;
    default: return labels.failed;
  }
}

function NewDistrictAccount({
  labels,
  action,
  token,
}: {
  labels?: InvitationLabels;
  action: PasswordAction;
  token: string;
}) {
  const [state, submit, pending] = React.useActionState(action, {});
  return (
    <form action={submit} className="fields">
      <input type="hidden" name="token" value={token} />
      <label className="field">
        {labels?.password ?? "Create a password"}
        <input
          className={labels && "aivo-access-field"}
          type="password"
          name="password"
          autoComplete="new-password"
          required
          minLength={8}
        />
      </label>
      <label className="field">
        {labels?.confirm ?? "Confirm password"}
        <input
          className={labels && "aivo-access-field"}
          type="password"
          name="confirm"
          autoComplete="new-password"
          required
          minLength={8}
        />
      </label>
      {state.error && (
        <p role="alert" className="notice warn">
          {labels && state.error === "AIVO could not verify this invitation. Reopen the invitation to try again."
            ? labels.reopen
            : state.error}
        </p>
      )}
      <button type="submit" className={labels ? "aivo-access-primary" : "primary"} disabled={pending}>
        {pending
          ? (labels?.activating ?? "Activating…")
          : (labels?.activate ?? "Create account and accept invitation")}
      </button>
    </form>
  );
}
function InvitePanel({
  invite,
  inviteLabels: labels,
  gateway,
  passwordAction,
  signOutAction,
  screenHref,
}: Required<Pick<Props, "gateway" | "screenHref">> &
  Pick<Props, "invite" | "inviteLabels" | "passwordAction" | "signOutAction">) {
  const [create, setCreate] = React.useState(false);
  const [receipt, setReceipt] = React.useState<Receipt | null>(null);
  const write = useWrite(undefined, labels ? (error) => inviteError(error, labels) : message);
  const primary = labels ? "aivo-access-primary" : "primary";
  const secondary = labels ? "aivo-access-secondary" : "secondary";
  const key = React.useId();
  if (!invite)
    return (
      <section className="card">
        <h2>District administrator invitation</h2>
        <p>
          Open the most recent AIVO invitation sent to your district email. The
          link identifies the district and the role being offered.
        </p>
        <a className="secondary" href={screenHref("DA2")}>
          Open district setup
        </a>
      </section>
    );
  if (invite.state !== "pending") {
    const reasons = {
      expired: "Invitation expired",
      used: "Invitation already used",
      revoked: "Invitation revoked",
      declined: "Invitation declined",
      unknown: "Invitation unavailable",
    };
    return (
      <section className="card">
        <h2>{reasons[invite.state]}</h2>
        <p>
          {invite.state === "used"
            ? "Sign in to check your current district access."
            : "Ask the issuing administrator for a new link if you need access."}
        </p>
        <a className="primary" href={externalSignIn}>
          District sign-in
        </a>
      </section>
    );
  }
  const returnPath =
    "/district-access?token=" + encodeURIComponent(invite.token);
  const signInHref = "/signin?returnTo=" + encodeURIComponent(returnPath);
  const signedInEmail = invite.sessionEmail?.trim().toLowerCase();
  if (
    invite.sessionEmail !== null &&
    (!signedInEmail || signedInEmail !== invite.email.trim().toLowerCase())
  )
    return (
      <section className={labels ? undefined : "card"}>
        <h2>{labels?.switchTitle ?? "Switch accounts to review this invitation"}</h2>
        {labels ? (
          <dl>
            <div>
              <dt>{labels.current}</dt>
              <dd>{signedInEmail ? <bdi dir="ltr">{invite.sessionEmail}</bdi> : labels.unavailable}</dd>
            </div>
            <div>
              <dt>{labels.email}</dt>
              <dd><bdi dir="ltr">{invite.email}</bdi></dd>
            </div>
          </dl>
        ) : signedInEmail ? (
          <p>
            Signed in as <strong>{invite.sessionEmail}</strong>. This invitation
            was sent to <strong>{invite.email}</strong>.
          </p>
        ) : (
          <p>
            The email address for this signed-in account is unavailable. This
            invitation was sent to <strong>{invite.email}</strong>.
          </p>
        )}
        <p>{labels?.switchInfo ?? "Sign out to return to the invitation and continue with the invited account."}</p>
        {signOutAction && (
          <form action={signOutAction}>
            <input
              type="hidden"
              name="districtInviteReturn"
              value={returnPath}
            />
            <button type="submit" className={primary}>
              {labels?.signOut ?? "Sign out of this account"}
            </button>
          </form>
        )}
      </section>
    );
  if (receipt)
    return (
      <section className={labels ? undefined : "card"}>
        <h2>{labels?.recorded ?? "Invitation decision recorded"}</h2>
        <p role="status">
          {labels ? (
            <>
              {receipt.state === "accepted" ? labels.accepted : receipt.state === "declined" ? labels.declined : receipt.state}
              {" · "}{labels.receipt} <bdi>{receipt.id}</bdi>
            </>
          ) : <>{receipt.state} · receipt {receipt.id}</>}
        </p>
        <a className={labels && primary} href={externalSignIn}>{labels?.continue ?? "Continue to district sign-in"}</a>
      </section>
    );
  const decide = (decision: "accept" | "decline") => {
    const submit = gateway.decideInvite;
    if (!submit || !invite.sessionEmail) return;
    void write.run(decision, async (id) => {
      const response = await submit(invite.token, decision, id);
      if (!response.id?.trim() || !response.state?.trim())
        throw new Error("missing receipt");
      setReceipt(response);
      return response;
    });
  };
  return (
    <section className={labels ? undefined : "card"}>
      {labels ? (
        <>
          <dl>
            <div>
              <dt>{labels.email}</dt>
              <dd><bdi dir="ltr">{invite.email}</bdi></dd>
            </div>
            <div>
              <dt>{labels.role}</dt>
              <dd>{labels.districtAdmin}</dd>
            </div>
            {invite.districtName && (
              <div>
                <dt>{labels.district}</dt>
                <dd><bdi>{invite.districtName}</bdi></dd>
              </div>
            )}
            <div>
              <dt>{labels.expires}</dt>
              <dd><InvitationExpiry value={invite.expiresAt} locale={labels.locale} /></dd>
            </div>
          </dl>
          <p>{labels.once}</p>
        </>
      ) : (
        <>
          <h2>Review the invitation</h2>
          <p>
            <strong>{invite.email}</strong>
            <br />
            District administrator
            {invite.districtName ? " · " + invite.districtName : ""}
          </p>
          <p className="sub">
            Use the latest email. This single-use invitation expires{" "}
            <time dateTime={invite.expiresAt}>{invite.expiresAt}</time>.
          </p>
        </>
      )}
      {invite.sessionEmail ? (
        <>
          <p>{labels?.matched ?? "Signed in with the invited email."}</p>
          {gateway.decideInvite ? (
            <div className="actions">
              <button
                className={primary}
                disabled={write.pending}
                onClick={() => decide("accept")}
              >
                {labels?.accept ?? "Accept invitation"}
              </button>
              <button
                className={secondary}
                disabled={write.pending}
                onClick={() => decide("decline")}
              >
                {labels?.decline ?? "Decline invitation"}
              </button>
            </div>
          ) : (
            <p className="notice warn">
              {labels?.unlinked ?? "This invitation needs an administrator to link your existing account to this district. Contact the sender to review your assignment."}
            </p>
          )}
        </>
      ) : (
        <>
          <div className="actions">
            <a href={signInHref} className={primary}>
              {labels?.signIn ?? "Sign in with my district account"}
            </a>
            {passwordAction && (
              <button
                type="button"
                className={secondary}
                aria-expanded={create}
                aria-controls={key}
                onClick={() => setCreate((v) => !v)}
              >
                {labels?.create ?? "Create a new account"}
              </button>
            )}
          </div>
          <p className="sub">
            {labels?.existing ?? "Already use AIVO? Sign in with your district method and reopen this invitation."}
          </p>
          {create && passwordAction && (
            <div id={key}>
              <NewDistrictAccount
                labels={labels}
                action={passwordAction}
                token={invite.token}
              />
            </div>
          )}
        </>
      )}
      {write.notice}
    </section>
  );
}

function DistrictChecklist({
  gateway,
  href,
}: {
  gateway: DistrictSetupGateway;
  href: (s: DistrictLinkScreen) => string;
}) {
  const { record, retry } = useRecord(gateway.readiness);
  return (
    <Panel record={record} retry={retry}>
      {(data) => <ChecklistBody data={data} href={href} />}
    </Panel>
  );
}
function ChecklistBody({
  data,
  href,
}: {
  data: LaunchReadiness;
  href: (s: DistrictLinkScreen) => string;
}) {
  const confirmed = milestones.filter(
    ([id]) => data.evidence[id]?.status === "confirmed",
  ).length;
  const missing = milestones.find(
    ([id]) => data.evidence[id]?.status !== "confirmed",
  );
  const verified = Object.keys(data.evidence).length > 0;
  return (
    <div className="grid">
      <section className="card">
        <h2>District onboarding</h2>
        <strong>
          {verified
            ? confirmed + " of " + milestones.length + " milestones confirmed"
            : "Milestone receipts unavailable"}
        </strong>
        {verified && (
          <progress
            value={confirmed}
            max={milestones.length}
            aria-label="Confirmed district onboarding milestones"
          />
        )}
        <ol className="list">
          {milestones.map(([id, label, owner], index) => {
            const evidence = data.evidence[id];
            return (
              <li className="li" key={id}>
                <span
                  className={
                    evidence?.status === "confirmed" ? "dot done" : "dot"
                  }
                  aria-hidden="true"
                >
                  {evidence?.status === "confirmed" ? "✓" : index + 1}
                </span>
                <div className="grow">
                  <strong>{label}</strong>
                  <br />
                  <small>
                    {owner}
                    {evidence?.detail ? " · " + evidence.detail : ""}
                  </small>
                </div>
                <span className="status">
                  {evidence?.status ?? "Unverified"}
                </span>
              </li>
            );
          })}
        </ol>
      </section>
      <section className="card">
        <h2>Next action</h2>
        <p>
          {data.schoolCount === 0
            ? "Add your first school and invite its administrator."
            : data.schoolCount +
              (data.schoolCount === 1 ? " school is" : " schools are") +
              " listed in the district directory."}
        </p>
        {verified && missing && (
          <p>
            {missing[1]} · {missing[2]}
          </p>
        )}
        <p>
          School registration, delivery of an invitation, a teacher-visible
          roster and the first learner start are tracked separately.
        </p>
        <div className="actions">
          <a
            className="primary"
            href={href(data.schoolCount === 0 ? "DA4" : "DA3")}
          >
            {data.schoolCount === 0
              ? "Add a school"
              : "Review district settings"}
          </a>
          <a className="secondary" href={href("DA6")}>
            View insights
          </a>
        </div>
      </section>
    </div>
  );
}

const policyLabels: Record<keyof PolicyValues, string> = {
  signIn: "Sign-in method",
  roster: "Roster source",
  personalized: "Personalized lessons",
  homework: "Homework helper",
  parentRequests: "Teacher invitations to parents",
};
function PolicyFields({
  settings,
  gateway,
  refresh,
  href,
}: {
  settings: SettingsView;
  gateway: DistrictSetupGateway;
  refresh: (receipt: Receipt) => void;
  href: (s: DistrictLinkScreen) => string;
}) {
  const policy = settings.policies;
  const [draft, setDraft] = React.useState<PolicyValues | null>(
    policy?.values ?? null,
  );
  const write = useWrite(refresh);
  const canEdit = !!(gateway.savePolicies && policy?.canEdit && draft);
  const verified = policy?.agreementVerified && policy.signInVerified;
  const hasChanged =
    policy &&
    draft &&
    (Object.keys(policy.values) as (keyof PolicyValues)[]).some(
      (k) => draft[k] !== policy.values[k],
    );
  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (
      !canEdit ||
      !verified ||
      !hasChanged ||
      !policy ||
      !draft ||
      !gateway.savePolicies
    )
      return;
    const save = gateway.savePolicies,
      revision = policy.revision;
    void write.run(JSON.stringify([revision, draft]), (id) =>
      save({ expectedRevision: revision, values: draft, operationId: id }),
    );
  }
  return (
    <section className="card">
      <h2>District defaults</h2>
      {settings.districtName && <p>{settings.districtName}</p>}
      {settings.sso && (
        <p>
          Current single sign-on configuration · <strong>{settings.sso}</strong>
        </p>
      )}
      <form onSubmit={submit}>
        <div className="fields">
          {(Object.keys(policyLabels) as (keyof PolicyValues)[]).map((key) => (
            <label className="field" key={key}>
              {policyLabels[key]}
              <select
                value={draft?.[key] ?? ""}
                disabled={!canEdit || write.pending}
                onChange={(event) => {
                  const value = event.currentTarget.value;
                  setDraft((current) =>
                    current ? { ...current, [key]: value } : current,
                  );
                }}
              >
                {!draft && (
                  <option value="">Effective policy unavailable</option>
                )}
                {policyOptions[key].map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <p className="sub">
          {policy
            ? "Policy source · " +
              policy.source +
              " · revision " +
              policy.revision
            : "The district policy service has not supplied its effective settings."}
        </p>
        <ul className="list">
          <li className="li">
            Agreement and learner-data process{" "}
            <strong>
              {policy?.agreementVerified ? "Verified" : "Awaiting verification"}
            </strong>
          </li>
          <li className="li">
            Test-account sign-in{" "}
            <strong>
              {policy?.signInVerified ? "Verified" : "Awaiting verification"}
            </strong>
          </li>
        </ul>
        <div className="actions">
          <button
            className="primary"
            disabled={!canEdit || !verified || !hasChanged || write.pending}
            type="submit"
          >
            {write.pending ? "Saving…" : "Save district defaults"}
          </button>
          <a href={href("DA2")} className="secondary">
            Back to checklist
          </a>
        </div>
      </form>
      {write.notice}
      <div className="actions">
        <a href="/admin/district/sso">Configure sign-in</a>
        <a href="/admin/district/integrations">Manage roster connections</a>
        <a href="/admin/district/whole-learner-content">
          Review governed content policy
        </a>
      </div>
    </section>
  );
}
function Policies({
  gateway,
  href,
}: {
  gateway: DistrictSetupGateway;
  href: (s: DistrictLinkScreen) => string;
}) {
  const { record, retry } = useRecord(gateway.settings);
  const [saved, setSaved] = React.useState<Receipt | null>(null);
  return (
    <>
      {saved && (
        <p role="status" className="notice">
          Policy request recorded · {saved.state} · receipt {saved.id}
        </p>
      )}
      <Panel record={record} retry={retry}>
        {(data) => (
          <PolicyFields
            key={data.policies?.revision ?? "legacy"}
            settings={data}
            gateway={gateway}
            href={href}
            refresh={(receipt) => {
              setSaved(receipt);
              retry();
            }}
          />
        )}
      </Panel>
    </>
  );
}
function ContinuityPanel({ gateway }: { gateway: DistrictSetupGateway }) {
  const { record, retry } = useRecord(gateway.continuity);
  const [saved, setSaved] = React.useState<Receipt | null>(null);
  return (
    <>
      {saved && (
        <p role="status" className="notice">
          Continuity action recorded · {saved.state} · receipt {saved.id}
        </p>
      )}
      <Panel record={record} retry={retry}>
        {(data) => (
          <ContinuityBody
            data={data}
            gateway={gateway}
            refresh={(receipt) => {
              setSaved(receipt);
              retry();
            }}
          />
        )}
      </Panel>
    </>
  );
}
function ContinuityBody({
  data,
  gateway,
  refresh,
}: {
  data: Continuity;
  gateway: DistrictSetupGateway;
  refresh: (receipt: Receipt) => void;
}) {
  const [successor, setSuccessor] = React.useState(""),
    [reason, setReason] = React.useState("");
  const write = useWrite(refresh);
  const revision = data.revision;
  const submitHandoff = (event: React.FormEvent) => {
    event.preventDefault();
    const email = successor.trim();
    if (!revision || !data.canPropose || !email || !gateway.proposeHandoff)
      return;
    const save = gateway.proposeHandoff;
    void write.run(JSON.stringify(["handoff", revision, email]), (id) =>
      save(email, revision, id),
    );
  };
  const decideHandoff = (act: HandoffAction) => {
    const handoff = data.handoff,
      decide = gateway.decideHandoff;
    if (!handoff || !decide || !revision || !handoff.actions.includes(act))
      return;
    void write.run(JSON.stringify([handoff.id, revision, act]), (id) =>
      decide(handoff.id, act, revision, id),
    );
  };
  const requestReview = (event: React.FormEvent) => {
    event.preventDefault();
    const request = gateway.openExit;
    if (!request || !data.canOpenExit || !revision || !reason.trim()) return;
    void write.run(JSON.stringify(["exit", revision, reason]), (id) =>
      request(reason.trim(), revision, id),
    );
  };
  const decideExit = (act: CaseAction) => {
    const exit = data.exitCase,
      decide = gateway.decideExit;
    if (!exit || !decide || !revision || !exit.actions.includes(act)) return;
    void write.run(JSON.stringify([exit.id, revision, act]), (id) =>
      decide(exit.id, act, revision, id),
    );
  };
  return (
    <>
      <div className="grid">
        <section className="card">
          <h2>District ownership</h2>
          <p>
            {data.administrators} active district{" "}
            {data.administrators === 1 ? "administrator" : "administrators"}
          </p>
          {data.handoff ? (
            <>
              <p>Successor · {data.handoff.recipient}</p>
              <p className="notice">{data.handoff.status}</p>
              <div className="actions">
                {data.handoff.actions.map((act) => (
                  <button
                    key={act}
                    disabled={
                      !gateway.decideHandoff || !revision || write.pending
                    }
                    onClick={() => decideHandoff(act)}
                  >
                    {
                      {
                        accept: "Accept handover",
                        decline: "Decline handover",
                        cancel: "Cancel request",
                      }[act]
                    }
                  </button>
                ))}
              </div>
            </>
          ) : (
            <form onSubmit={submitHandoff}>
              <label className="field">
                Successor’s district email
                <input
                  required
                  name="successor"
                  type="email"
                  autoComplete="off"
                  disabled={!data.canPropose || !gateway.proposeHandoff}
                  value={successor}
                  onChange={(e) => setSuccessor(e.target.value)}
                />
              </label>
              <p className="notice">
                The current administrator retains access until an authorized
                successor accepts.
              </p>
              <button
                className="primary"
                disabled={
                  !revision ||
                  !data.canPropose ||
                  !gateway.proposeHandoff ||
                  write.pending
                }
                type="submit"
              >
                Request ownership transfer
              </button>
            </form>
          )}
          {!revision && (
            <p className="sub">
              A verified ownership transfer requires a district continuity case.
              Contact your AIVO implementation lead while the current
              administrator still has access.
            </p>
          )}
          <a href="/admin/district/admins">View district administrators</a>
        </section>
        <section className="card">
          <h2>Contract and data</h2>
          <p>
            Subscription ·{" "}
            <strong>{data.settings.subscriptionStatus ?? "Unavailable"}</strong>
          </p>
          <p>
            Current subscription period ends ·{" "}
            {data.settings.periodEnd ? (
              <time dateTime={data.settings.periodEnd}>
                {data.settings.periodEnd}
              </time>
            ) : (
              "Unavailable"
            )}
          </p>
          <a className="secondary" href="/admin/district/exports">
            Open authorized export requests
          </a>
          {data.exitCase ? (
            <>
              <p>
                Case {data.exitCase.id} · {data.exitCase.status}
              </p>
              <p>Next owner · {data.exitCase.nextOwner}</p>
              <p>
                Retention hold ·{" "}
                {data.exitCase.hold === null
                  ? "Awaiting review"
                  : data.exitCase.hold
                    ? "In place"
                    : "No hold recorded"}
              </p>
              <div className="actions">
                {data.exitCase.actions.map((act) => (
                  <button
                    key={act}
                    disabled={!gateway.decideExit || !revision || write.pending}
                    onClick={() => decideExit(act)}
                  >
                    {act === "requestArchive"
                      ? "Request scoped archive"
                      : "Submit nonrenewal for review"}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <form onSubmit={requestReview}>
              <label className="field">
                Reason for contract review
                <textarea
                  required
                  value={reason}
                  maxLength={1000}
                  disabled={!data.canOpenExit || !gateway.openExit}
                  onChange={(e) => setReason(e.target.value)}
                />
              </label>
              <button
                type="submit"
                disabled={
                  !data.canOpenExit ||
                  !gateway.openExit ||
                  !revision ||
                  write.pending
                }
              >
                Request nonrenewal review
              </button>
            </form>
          )}
          <p className="sub">
            The governance team reviews the contract, data-return scope,
            retention schedule and holds before disposition.
          </p>
        </section>
      </div>
      {write.notice}
    </>
  );
}
export function DistrictSetup({
  screen,
  gateway = districtSetupGateway,
  invite,
  inviteLabels,
  passwordAction,
  signOutAction,
  screenHref = districtLaunchHref,
}: Props) {
  switch (screen) {
    case "DA1":
      return (
        <InvitePanel
          key={invite?.state === "pending" ? invite.token : invite?.state}
          invite={invite}
          inviteLabels={inviteLabels}
          passwordAction={passwordAction}
          signOutAction={signOutAction}
          gateway={gateway}
          screenHref={screenHref}
        />
      );
    case "DA2":
      return <DistrictChecklist gateway={gateway} href={screenHref} />;
    case "DA3":
      return <Policies gateway={gateway} href={screenHref} />;
    case "DA7":
      return <ContinuityPanel gateway={gateway} />;
  }
}
