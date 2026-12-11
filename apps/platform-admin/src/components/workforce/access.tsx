"use client";
import { useState } from "react";
import { WorkforceRecord } from "@/components/control-records/workforce";
import { api, hash, verifyAction, type Me, type Row } from "./api";
import {
  Field,
  Fields,
  Feedback,
  Loading,
  Table,
  short,
  strings,
  time,
  useAction,
  useRead,
} from "./shared";
import { STAFF_CONFIG_CHANGE_PATH } from "@aivo/admin-contracts/staff-config-change";
import { requestFromTerms, type ConfigChangeTerms } from "@/app/platform/config/config-api";

/** Frozen configuration terms as scalar review fields; the reviewer sees exactly what will be written. */
function configTermsFields(t: ConfigChangeTerms): Row {
  return {
    domain: t.domain,
    operation: t.operation,
    basedOnVersion: t.baseVersion,
    ...(t.operation === "rollback"
      ? { restoresVersion: t.toVersion }
      : { changes: Object.entries(t.values ?? {}).map(([k, v]) => k + " = " + String(v)).join("; ") }),
    justification: t.justification,
    changeReference: t.changeRef,
    ...(t.appliedVersion ? { appliedVersion: t.appliedVersion } : {}),
  };
}
export const roleNames: Record<string, string> = {
  sys: "System administration",
  ops: "Operations",
  sales: "Sales",
  support: "Support",
  marketing: "Marketing",
  finance: "Finance",
  privacy: "Privacy",
  audit: "Audit",
};
export function Sessions({ me }: { me: Me }) {
  const [cursor, setCursor] = useState(""),
    [v, refresh] = useState(0),
    [choice, select] = useState<Row | null>(null);
  const list = useRead(
      "auth/sessions?limit=25" + (cursor ? "&cursor=" + cursor : ""),
      v,
    ),
    action = useAction();
  return (
    <section>
      <h2>My staff sessions</h2>
      <Feedback value={action} />
      {!list.data ? (
        <Loading error={list.error} />
      ) : (
        <>
          <Table head={["Login", "Last activity", "Expires", "Status", ""]}>
            {list.data.items.map((r: Row) => (
              <tr key={r.sessionRef}>
                <td>{r.current ? "This browser" : short(r.sessionRef)}</td>
                <td>{time(r.lastSeen)}</td>
                <td>{time(r.expiresAt)}</td>
                <td>{r.state}</td>
                <td>
                  {r.state === "active" &&
                    (r.current ||
                      me.permissions.includes("sessions.delete")) && (
                      <button disabled={action.busy} onClick={() => select(r)}>
                        End login
                      </button>
                    )}
                </td>
              </tr>
            ))}
          </Table>
          {list.data.nextCursor && (
            <button onClick={() => setCursor(list.data!.nextCursor)}>
              Next page
            </button>
          )}
          {cursor && <button onClick={() => setCursor("")}>First page</button>}
        </>
      )}
      {choice && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const reason = strings(e.currentTarget).reason;
            void action.run(async () => {
              const handle = choice.current
                ? undefined
                : await verifyAction(
                    hash(
                      {
                        action: "sessions.delete",
                        actor: me.staffId,
                        sessionRef: choice.sessionRef,
                        revision: choice.revision,
                        reason,
                      },
                      true,
                    ),
                  );
              await api(
                "auth/sessions/" + choice.sessionRef,
                "DELETE",
                { reason, stepUpHandle: handle },
                {
                  "if-match": '"' + choice.revision + '"',
                  "idempotency-key": crypto.randomUUID(),
                },
              );
              if (choice.current) location.replace("/login");
              select(null);
              refresh((n) => n + 1);
              return "Login ended.";
            });
          }}
        >
          <h3>
            End{" "}
            {choice.current
              ? "this browser’s login"
              : "login " + short(choice.sessionRef)}
            ?
          </h3>
          <label>
            Reason
            <select name="reason">
              <option value="no-longer-needed">No longer needed</option>
              <option value="unrecognized-login">Unrecognized login</option>
            </select>
          </label>
          <button type="submit" disabled={action.busy}>Confirm end login</button>
          <button type="button" onClick={() => select(null)}>
            Cancel
          </button>
        </form>
      )}
    </section>
  );
}
export function Directory({ me, controlRecords = false }: { me: Me; controlRecords?: boolean }) {
  const [cursor, setCursor] = useState(""),
    [person, select] = useState<Row | null>(null),
    [v, refresh] = useState(0),
    action = useAction();
  const staff = useRead("staff" + (cursor ? "?cursor=" + cursor : ""), v),
    roles = useRead(me.permissions.includes("roles.view") ? "roles" : null);
  const entries = useRead(
    !controlRecords && person && me.permissions.includes("assignments.view")
      ? "staff/" + person.staffId + "/assignments"
      : null,
    v,
  );
  const [role, setRole] = useState("support"),
    [operation, setOperation] = useState("grant");
  return (
    <>
      <section>
        <h2>Staff directory</h2>
        <Feedback value={action} />
        {!staff.data ? (
          <Loading error={staff.error} />
        ) : (
          <>
            <Table
              head={["Staff reference", "Identity", "Authority revision", ""]}
            >
              {staff.data.items.map((r: Row) => (
                <tr key={r.staffId}>
                  <td>{r.staffId}</td>
                  <td>{r.enabled ? "Enabled" : "Suspended"}</td>
                  <td>{r.epoch}</td>
                  <td>
                    <button onClick={() => select(r)}>Inspect staff</button>
                  </td>
                </tr>
              ))}
            </Table>
            {staff.data.nextCursor && (
              <button
                onClick={() => {
                  select(null);
                  setCursor(staff.data!.nextCursor);
                }}
              >
                Next page
              </button>
            )}
            {cursor && (
              <button onClick={() => setCursor("")}>First page</button>
            )}
          </>
        )}
      </section>
      {person && (
        <section>
          {controlRecords ? (
            <WorkforceRecord key={person.staffId} person={person} me={me} version={v} />
          ) : <>
          <h2>Staff assignments</h2>
          <p>{person.staffId}</p>
          {entries.data ? (
            <Table head={["Role", "Scope", "Start", "End", "State"]}>
              {entries.data.items.map((r: Row) => (
                <tr key={r.id}>
                  <td>{roleNames[r.role_id]}</td>
                  <td>{r.scope_keys.join(", ")}</td>
                  <td>{time(r.starts_at)}</td>
                  <td>{r.ends_at ? time(r.ends_at) : "Permanent"}</td>
                  <td>{r.revoked_at ? "Revoked" : "Recorded"}</td>
                </tr>
              ))}
            </Table>
          ) : (
            <Loading error={entries.error} />
          )}
          </>}
          {person.staffId !== me.staffId &&
            me.permissions.includes("accessRequests.create") &&
            roles.data && (
              <form
                key={person.staffId}
                onSubmit={(e) => {
                  e.preventDefault();
                  const data = new FormData(e.currentTarget);
                  void action.run(async () => {
                    const op = data.get("operation"),
                      now = new Date();
                    const body: Row = {
                      target: person.staffId,
                      epoch: person.epoch,
                      operation: op,
                      reasonCode: data.get("reason"),
                    };
                    if (op === "grant")
                      Object.assign(body, {
                        role,
                        scopeKeys: [data.get("scope")],
                        permissions: data.getAll("permissions"),
                        kind: "temporary",
                        startAt: now.toISOString(),
                        endsAt: new Date(
                          now.getTime() + 4 * 3600000,
                        ).toISOString(),
                      });
                    const rec = await api("access/requests", "POST", body);
                    refresh((n) => n + 1);
                    return (
                      "Access request " +
                      rec.requestId +
                      " is ready for proposal in Approvals."
                    );
                  });
                }}
              >
                <h3>Request an access change</h3>
                <label>
                  Operation
                  <select
                    name="operation"
                    value={operation}
                    onChange={(e) => setOperation(e.target.value)}
                  >
                    <option value="grant">Grant a four-hour assignment</option>
                    <option value="offboard">Offboard this employee</option>
                  </select>
                </label>
                {operation === "grant" && (
                  <>
                    <label>
                      Requested role
                      <select
                        value={role}
                        onChange={(e) => setRole(e.target.value)}
                      >
                        {roles.data.items.map((r: Row) => (
                          <option key={r.role} value={r.role}>
                            {roleNames[r.role]}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Grant scope
                      <input name="scope" required />
                    </label>
                    <label>
                      Grant permissions
                      <select required multiple name="permissions">
                        {roles.data.items
                          .find((r: Row) => r.role === role)
                          ?.permissions.map((p: Row) => (
                            <option key={p.permission}>{p.permission}</option>
                          ))}
                      </select>
                    </label>
                  </>
                )}
                <Field title="Reason code" name="reason" />
                <button type="submit" disabled={action.busy}>Create request</button>
              </form>
            )}
        </section>
      )}
      {roles.data && (
        <section>
          <h2>Role permissions</h2>
          <p>Each assignment can narrow these role permissions.</p>
          {roles.data.items.map((r: Row) => (
            <details key={r.role}>
              <summary>
                {roleNames[r.role]} · {r.permissions.length} permissions
              </summary>
              <Table head={["Permission", "Scope code"]}>
                {r.permissions.map((p: Row) => (
                  <tr key={p.permission}>
                    <td>{p.permission}</td>
                    <td>{p.scope}</td>
                  </tr>
                ))}
              </Table>
            </details>
          ))}
        </section>
      )}
    </>
  );
}
export function Approvals({ me }: { me: Me }) {
  const [v, refresh] = useState(0),
    [selection, select] = useState<string | null>(null),
    action = useAction();
  const queue = useRead("approvals", v),
    requests = useRead(
      me.permissions.includes("accessRequests.view") ? "access/requests" : null,
      v,
    );
  const r = queue.data?.items.find((a: Row) => a.id === selection),
    mine = r?.maker_id === me.staffId;
  const refund = useRead(
    r?.kind === "refunds" && me.permissions.includes("refunds.view")
      ? "finance/refunds/by-approval/" + r.id
      : null,
    v,
  );
  const current = r && Date.parse(r.expires_at) > Date.now() && !r.consumed_at;
  const reviewable =
    r &&
    (r.frozen_audience ||
      r.runtime_policy ||
      r.config_change ||
      r.access_change ||
      refund.data?.approvalId === r.id);
  async function decide(row: Row, decision: string) {
    const reasonCode =
      decision === "approve" ? "terms-reviewed" : "terms-refused";
    const handle = await verifyAction(
      hash(
        {
          actionId: row.id,
          revision: row.revision,
          payloadHash: row.payload_hash,
          decision,
          reasonCode,
        },
        true,
      ),
    );
    await api(
      "approvals/" + row.id + "/decision",
      "POST",
      {
        decision,
        reasonCode,
        expectedActionHash: row.payload_hash,
        stepUpHandle: handle,
      },
      { "if-match": String(row.revision) },
    );
    refresh((n) => n + 1);
    return "Decision recorded.";
  }
  async function execute(row: Row) {
    if (row.access_change) {
      const x = row.access_change,
        requestId = requests.data?.items.find(
          (a: Row) => a.action_id === row.id,
        )?.id;
      if (!requestId) throw Error("Request unavailable");
      const suffix =
        x.operation === "offboard"
          ? "offboarding"
          : x.operation === "grant"
            ? "assignments"
            : "assignments/" + x.assignmentId;
      await api(
        "staff/" + x.target + "/" + suffix,
        x.operation === "revoke"
          ? "DELETE"
          : x.operation === "replace"
            ? "PATCH"
            : "POST",
        { requestId },
        { "if-match": String(x.epoch) },
      );
    } else {
      const h = await verifyAction(row.payload_hash);
      if (row.frozen_audience) {
        const a = row.frozen_audience;
        const j = await api(
          "adult-audiences/exports",
          "POST",
          {
            approvalId: row.id,
            campaignRef: a.campaignRef,
            purpose: a.purpose,
            channel: a.channel,
            scope: a.scope,
            recipientEndpointRef: a.recipientEndpointRef,
            format: a.format,
          },
          { "x-step-up-handle": h },
        );
        refresh((n) => n + 1);
        return (
          "Destination release " +
          j.exportJobId +
          " · " +
          j.state.replaceAll("_", " ")
        );
      }
      if (row.config_change) {
        const res = await api(
          STAFF_CONFIG_CHANGE_PATH,
          "POST",
          { ...requestFromTerms(row.config_change), approvalId: row.id },
          { "x-step-up-handle": h, "idempotency-key": crypto.randomUUID() },
        );
        refresh((n) => n + 1);
        return "Configuration version " + res.receipt?.version + " applied.";
      }
      const p = row.runtime_policy;
      await api(
        row.kind === "modelOversight"
          ? "operations/ai/holds"
          : "operations/connectors/changes",
        "POST",
        {
          approvalId: row.id,
          target: p.target,
          held: p.held,
          reason: p.reason,
          revision: p.revision,
        },
        { "x-step-up-handle": h },
      );
    }
    refresh((n) => n + 1);
    return "Approved change applied.";
  }
  return (
    <>
      <section>
        <div className="wf-heading">
          <h2>Approval queue</h2>
          <button onClick={() => refresh((n) => n + 1)}>Refresh queue</button>
        </div>
        <Feedback value={action} />
        {!queue.data ? (
          <Loading error={queue.error} />
        ) : (
          <Table head={["Action", "Scope", "Decision", "Expires", ""]}>
            {queue.data.items.map((a: Row) => (
              <tr key={a.id}>
                <td>{a.kind}</td>
                <td>{a.scope_key}</td>
                <td>{a.consumed_at ? "Applied" : (a.decision ?? "Pending")}</td>
                <td>{time(a.expires_at)}</td>
                <td>
                  <button onClick={() => select(a.id)}>Review</button>
                </td>
              </tr>
            ))}
          </Table>
        )}
        {r && (
          <div className="wf-review">
            <h3>Review frozen terms</h3>
            <Fields
              obj={{
                reference: r.id,
                maker: r.maker_id,
                expires: time(r.expires_at),
                ...r.runtime_policy,
                ...r.frozen_audience,
                ...r.access_change,
                ...(r.config_change ? configTermsFields(r.config_change) : {}),
                ...(r.kind === "refunds" ? refund.data : {}),
              }}
            />
            {current &&
              reviewable &&
              !mine &&
              r.beneficiary_id !== me.staffId &&
              !r.decision &&
              me.permissions.includes(r.kind + ".approve") && (
                <div className="wf-actions">
                  <button
                    disabled={action.busy}
                    onClick={() => action.run(() => decide(r, "approve"))}
                  >
                    Verify and approve
                  </button>
                  <button
                    disabled={action.busy}
                    onClick={() => action.run(() => decide(r, "deny"))}
                  >
                    Verify and decline
                  </button>
                </div>
              )}
            {current &&
              mine &&
              r.decision === "approve" &&
              reviewable &&
              r.kind !== "refunds" && (
                <button
                  disabled={action.busy}
                  onClick={() => action.run(() => execute(r))}
                >
                  Apply approved action
                </button>
              )}
            {current && mine && !r.decision && (
              <p>Waiting for a different authorized employee to review.</p>
            )}
          </div>
        )}
      </section>
      {requests.data && (
        <section>
          <h2>Access requests</h2>
          <Table head={["Change", "Beneficiary", "Reason", "Action"]}>
            {requests.data.items.map((a: Row) => (
              <tr key={a.id}>
                <td>{a.payload?.operation}</td>
                <td>{short(a.beneficiary)}</td>
                <td>{a.payload?.reasonCode}</td>
                <td>
                  {me.activeRole === "sys" &&
                  a.beneficiary !== me.staffId &&
                  !a.action_id ? (
                    <details>
                      <summary>Review request</summary>
                      <Fields obj={a.payload} />
                      <button
                        disabled={action.busy}
                        onClick={() =>
                          action.run(async () => {
                            const digest = hash(a.payload, true),
                              handle = await verifyAction(digest);
                            await api("approvals", "POST", {
                              domain:
                                a.payload.kind === "emergency"
                                  ? "emergency"
                                  : "assignments",
                              intentId: a.id,
                              actionHash: await digest,
                              eligibleReviewerGroup: "sys",
                              reason: a.payload.reasonCode,
                              stepUpHandle: handle,
                            });
                            refresh((n) => n + 1);
                            return "Sent for independent approval.";
                          })
                        }
                      >
                        Verify and propose
                      </button>
                    </details>
                  ) : a.action_id ? (
                    "In approval queue"
                  ) : (
                    "Requested"
                  )}
                </td>
              </tr>
            ))}
          </Table>
        </section>
      )}
    </>
  );
}
