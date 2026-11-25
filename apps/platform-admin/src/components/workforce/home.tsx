"use client";
import type { Me, Row } from "./api";
import { useRead } from "./shared";
type Link = readonly [string, string, string, string];
type Indicator = {
  label: string;
  path: string;
  target: string;
  value: (r: Row) => number | string;
};
export function WorkforceHome({
  me,
  links,
}: {
  me: Me;
  links: readonly Link[];
}) {
  const visible = new Set(links.map((l) => l[0])),
    result: Indicator[] = [];
  const add = (
    target: string,
    label: string,
    path: string,
    value: Indicator["value"],
  ) => {
    if (visible.has(target)) result.push({ label, path, value, target });
  };
  add(
    "directory",
    "Enabled staff on this page",
    "staff",
    (r) => r.items.filter((s: Row) => s.enabled).length,
  );
  add(
    "spend",
    "Accounting books in view",
    "finance/spend",
    (r) => new Set(r.items.map((x: Row) => x.book)).size,
  );
  add(
    "privacy",
    "Assigned cases on this page",
    "privacy/cases",
    (r) => r.items.length,
  );
  add(
    "models",
    "Models on hold",
    "operations/ai",
    (r) => r.items.filter((x: Row) => x.held).length,
  );
  add(
    "approvals",
    "Awaiting review in queue",
    "approvals",
    (r) =>
      r.items.filter(
        (x: Row) =>
          !x.decision &&
          !x.consumed_at &&
          Date.parse(x.expires_at) > Date.now(),
      ).length,
  );
  add(
    "reports",
    "Released reports",
    "reports/released-catalog?workspace=" + me.activeRole,
    (r) => r.items.length,
  );
  add(
    "sessions",
    "Active logins on this page",
    "auth/sessions?limit=25",
    (r) => r.items.filter((x: Row) => x.state === "active").length,
  );
  return (
    <>
      {result.length > 0 && (
        <div className="wf-indicators">
          {result.slice(0, 3).map((i) => (
            <IndicatorCard key={i.path} indicator={i} />
          ))}
        </div>
      )}
      <h2 className="wf-section-title">Workspaces</h2>
      <div className="wf-cards">
        {links.map(([key, label, , desc]) => (
          <a href={"#" + key} key={key}>
            <strong>{label}</strong>
            <p>{desc}</p>
            <span aria-hidden="true">→</span>
          </a>
        ))}
      </div>
    </>
  );
}
function IndicatorCard({ indicator }: { indicator: Indicator }) {
  const r = useRead(indicator.path);
  return (
    <a className="wf-indicator" href={"#" + indicator.target}>
      <span>{indicator.label}</span>
      <strong>
        {r.data ? indicator.value(r.data) : r.error ? "Unavailable" : "…"}
      </strong>
    </a>
  );
}
