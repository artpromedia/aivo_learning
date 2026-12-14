"use client";
import { useCallback, useEffect, useState } from "react";
import { api, textError, type Me } from "./api";
import { Approvals, Directory, roleNames, Sessions } from "./access";
import { Audit, Audience, Policies, Spend } from "./governance";
import { WorkforceHome } from "./home";
import { Progress, MyAccess } from "./progress";
import { Refunds } from "./refunds";
import type { ReactNode } from "react";
import { Reports } from "./reports";
import { Loading, Table, useRead, time } from "./shared";
import { additionalWorkspaces } from "./tasks";
import { CaseLookup } from "./CaseLookup";
import type { CaseAccess } from "@/lib/auth/case-access";
import "./workforce.css";

const areas = [
  [
    "directory",
    "Staff and roles",
    "staff.view",
    "Inspect workforce identities and propose time-limited access.",
  ],
  [
    "approvals",
    "Approvals",
    "*",
    "Inspect frozen terms and record independent decisions.",
  ],
  [
    "my-access",
    "My access",
    "accessRequests.view",
    "Inspect the scopes and permissions granted to your current assignment.",
  ],
  [
    "progress",
    "Learning progress",
    "progress.view",
    "Inspect released progress by reporting level and month.",
  ],
  [
    "sessions",
    "My sessions",
    "sessions.view",
    "Inspect or end an active workforce login.",
  ],
  [
    "reports",
    "Reports and schedules",
    "reports.view",
    "Open released metrics, export a report or schedule it to your inbox.",
  ],
  [
    "audit",
    "Audit evidence",
    "auditEvents.view",
    "Filter staff events and retrieve authorized evidence.",
  ],
  [
    "models",
    "Model controls",
    "modelOversight.view",
    "Review serving holds for models in your environment.",
  ],
  [
    "connectors",
    "Connector controls",
    "integrations.view",
    "Review access holds for registered providers.",
  ],
  [
    "refunds",
    "Refunds",
    "refunds.view",
    "Prepare a refund, check its approval and retrieve the processor receipt.",
  ],
  [
    "spend",
    "Hosted AI spend",
    "payments.view",
    "Review settled charges and outstanding reservations.",
  ],
  [
    "audiences",
    "Adult audiences",
    "consentContacts.view",
    "Prepare a masked, consent-verified campaign audience.",
  ],
  [
    "privacy",
    "Privacy cases",
    "privacyCases.view",
    "Inspect the status and deadlines of cases assigned to you.",
  ],
] as const;
function accessible(me: Me, id: string, permission: string) {
  if (id === "directory" || id === "connectors")
    return (
      me.activeRole === "sys" &&
      me.scopeKeys.includes("platform") &&
      me.permissions.includes(permission)
    );
  if (
    (id === "models" && me.activeRole !== "ops") ||
    (id === "privacy" && me.activeRole !== "privacy") ||
    (id === "spend" && me.activeRole !== "finance")
  )
    return false;
  if (id === "approvals")
    return (
      me.permissions.includes("accessRequests.view") ||
      me.permissions.some(
        (p) =>
          p.endsWith(".approve") ||
          p === "consentContacts.export" ||
          p === "modelOversight.edit" ||
          p === "integrations.edit" ||
          p === "settings.edit",
      )
    );
  return me.permissions.includes(permission);
}
function Privacy() {
  const [cursor, setCursor] = useState(""),
    list = useRead("privacy/cases" + (cursor ? "?cursor=" + cursor : ""));
  return (
    <section>
      <h2>Assigned rights requests</h2>
      {!list.data ? (
        <Loading error={list.error} />
      ) : (
        <>
          <Table
            head={[
              "Case",
              "Request type",
              "Status",
              "Fulfillment due",
              "Identity verified",
            ]}
          >
            {list.data.items.map(
              (r: {
                id: string;
                type: string;
                status: string;
                due: string | null;
                verified: boolean;
              }) => (
                <tr key={r.id}>
                  <td>{r.id}</td>
                  <td>{r.type}</td>
                  <td>{r.status.replaceAll("_", " ")}</td>
                  <td>{r.due ? time(r.due) : "Unassigned"}</td>
                  <td>{r.verified ? "Verified" : "Pending"}</td>
                </tr>
              ),
            )}
          </Table>
          {list.data.nextCursor && (
            <button onClick={() => setCursor(list.data!.nextCursor)}>
              Next page
            </button>
          )}
          {cursor && <button onClick={() => setCursor("")}>First page</button>}
        </>
      )}
    </section>
  );
}
export interface AdditionalWorkspace {
  id: string;
  title: string;
  permission: string;
  description: string;
  roles: readonly string[];
  render: (me: Me) => ReactNode;
}
export function WorkforceConsole({
  additional = additionalWorkspaces,
  controlRecords = false,
  caseAccess,
  flagInventory,
}: { flagInventory?: { staffId:string; assignment:string; epoch:number; scope:string; panel:ReactNode }; caseAccess?: CaseAccess; controlRecords?: boolean; additional?: readonly AdditionalWorkspace[] } = {}) {
  const [me, setMe] = useState<Me | null>(null),
    [message, setMessage] = useState(""),
    [active, setActive] = useState("home"),
    [generation, bump] = useState(0);
  const [loading, setLoading] = useState(false);
  const reload = useCallback(() => bump((n) => n + 1), []);
  useEffect(() => {
    let valid = true,
      serial = 0;
    const controller = new AbortController();
    async function read() {
      const order = ++serial;
      if (document.visibilityState === "hidden") {
        setMe(null);
        return;
      }
      try {
        const data = await api<Me>(
          "me",
          "GET",
          undefined,
          undefined,
          controller.signal,
        );
        if (valid && order === serial) {
          setMe(data);
          setMessage("");
        }
      } catch (e) {
        if (valid && order === serial) {
          setMe(null);
          setMessage(textError(e));
        }
      }
    }
    function invalidate() {
      serial++;
      setMe(null);
      setMessage("Your staff session has ended. Sign in again.");
    }
    void read();
    const timer = setInterval(read, 30000);
    document.addEventListener("visibilitychange", read);
    window.addEventListener("pageshow", read);
    window.addEventListener("workforce-expired", invalidate);
    return () => {
      valid = false;
      controller.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", read);
      window.removeEventListener("pageshow", read);
      window.removeEventListener("workforce-expired", invalidate);
    };
  }, [generation]);
  useEffect(() => {
    if (!me) return;
    const until = Math.min(
      me.principal.expiresAtMs,
      me.principal.lastActiveAtMs + 900000,
      me.principal.authenticatedAtMs + 28800000,
    );
    const t = setTimeout(
      () => {
        setMe(null);
        reload();
      },
      Math.max(0, until - Date.now()),
    );
    return () => clearTimeout(t);
  }, [me, reload]);
  useEffect(() => {
    const change = () => setActive(location.hash.slice(1) || "home");
    change();
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  if (!me)
    return (
      <main className="wf wf-login">
        <h1>Staff workspace</h1>
        <Loading error={message} />
        {message && (
          <>
            <button onClick={reload}>Retry</button> <a href="/login">Sign in</a>
          </>
        )}
      </main>
    );
  const extensions = additional.filter(
    (x) =>
      x.roles.includes(me.activeRole) && me.permissions.includes(x.permission),
  );
  const links: readonly (readonly [string, string, string, string])[] = [
    ...areas.filter(([id, , p]) => accessible(me, id, p)),
    ...extensions.map(
      (x) => [x.id, x.title, x.permission, x.description] as const,
    ),
  ];
  const page = links.find((x) => x[0] === active);
  const id = page?.[0] ?? "home",
    title = page?.[1] ?? roleNames[me.activeRole] + " workspace";
  const section = () => {
    switch (id) {
      case "my-access":
        return <MyAccess me={me} />;
      case "progress":
        return <Progress me={me} />;
      case "sessions":
        return <Sessions me={me} />;
      case "approvals":
        return <Approvals me={me} />;
      case "directory":
        return <Directory me={me} controlRecords={controlRecords} />;
      case "reports":
        return <Reports me={me} />;
      case "audit":
        return <Audit me={me} />;
      case "audiences":
        return <Audience me={me} />;
      case "models":
      case "connectors":
        return <Policies key={id} me={me} model={id === "models"} />;
      case "refunds":
        return <Refunds me={me} />;
      case "spend":
        return <Spend />;
      case "privacy":
        return <Privacy />;
      default:
        if (id !== "home")
          return extensions.find((x) => x.id === id)?.render(me);
        return <WorkforceHome me={me} links={links} />;
    }
  };
  return (
    <div className="wf">
      <a
        className="wf-skip"
        href="#wf-main"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById("wf-main")?.focus();
        }}
      >
        Skip to workspace
      </a>
      <aside>
        <div className="wf-brand">
          <img src="/workforce/aivo.png" alt="AIVO" />
          <span>Staff console</span>
        </div>
        <nav aria-label="Staff workspaces">
          {[["home", "Workspace"], ...links].map(([key, label]) => (
            <a
              aria-current={id === key ? "page" : undefined}
              key={key}
              href={"#" + key}
            >
              {label}
            </a>
          ))}
        </nav>
        <form action="/api/auth/logout" method="post">
          <button type="submit">Sign out</button>
        </form>
      </aside>
      <main id="wf-main" tabIndex={-1}>
        <header>
          <span>Platform administration</span>
          <label>
            Active assignment{" "}
            <select
              aria-label="Active assignment"
              value={me.assignment.id}
              disabled={loading}
              onChange={async (e) => {
                const assignmentId = e.target.value;
                setLoading(true);
                setMe(null);
                try {
                  await api("me/active-role", "POST", { assignmentId });
                  location.hash = "home";
                } catch (err) {
                  setMessage(textError(err));
                } finally {
                  setLoading(false);
                  reload();
                }
              }}
            >
              {me.assignments.map((a) => (
                <option key={a.id} value={a.id}>
                  {roleNames[a.role]} · {a.id.slice(0, 8)}
                </option>
              ))}
            </select>
          </label>
        </header>
        <div className="wf-body">
          <p className="wf-context">
            {roleNames[me.activeRole]} / {id === "home" ? "Workspace" : title}
          </p>
          <div className="wf-heading">
            <h1>{title}</h1>
            <button
              onClick={() => {
                setMe(null);
                reload();
              }}
            >
              Refresh
            </button>
          </div>
          <div
            key={[
              me.staffId,
              me.assignment.id,
              me.principal.epoch,
              me.permissions.join(","),
              controlRecords ? me.scopeKeys.join(",") : "",
              id,
            ].join("|")}
          >
            {section()}
            {id === "home" && controlRecords && flagInventory && me.staffId === flagInventory.staffId &&
              me.assignment.kind !== "emergency" && me.assignment.id === flagInventory.assignment &&
              me.principal.epoch === flagInventory.epoch && me.scopeKeys.includes(flagInventory.scope) &&
              me.permissions.includes("featureFlags.view") && flagInventory.panel}
            {id === "home" && me.activeRole === "support" && me.assignment.kind !== "emergency" &&
              caseAccess?.assignment === me.assignment.id && caseAccess.epoch === me.principal.epoch &&
              me.permissions.includes("supportCases.view") && <>
                {caseAccess.learner && me.permissions.includes("learners.view") && <CaseLookup learner />}
                {caseAccess.status && me.permissions.includes("viewAs.view") && me.permissions.includes("viewAs.create") && <CaseLookup learner={false} />}
              </>}
          </div>
        </div>
      </main>
    </div>
  );
}
