import { getLocale, getTranslations } from "next-intl/server";
import { readReturnParam, recordHref, withParams } from "@aivo/admin-contracts/record-links";
import { mayManage, type PlatformSessionView } from "@/lib/auth/console";
import { platformRoleFromWire } from "@/lib/rbac/roles";
import {
  caseUnavailable, readControlRecord, sourceAge, type Directory, type Entry, type RecordQuery, type RecordSource,
} from "@/lib/platform-api/control-records";
import { EvidencePath, EvidenceTable } from "./graphics";
import s from "./records.module.css";

export async function RecordLink({ owner }: { owner: Directory }) {
  const t = await getTranslations("platformB.controlRecords");
  return <a className={s.open} href={"/platform/" + owner + "?records=1"}>{t("records")} <span aria-hidden="true">↗</span></a>;
}

async function language() {
  const [t, locale] = await Promise.all([getTranslations(), getLocale()]);
  const r = (key: string) => t("platformB.controlRecords." + key);
  const f = (key: string) => t("crossServiceReads.fields." + key);
  const unknown = t("platformB.common.unknown");
  const stamp = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "medium", timeZone: "UTC" });
  const at = (value?: string | null) => value ? <time dateTime={value}><bdi>{stamp.format(new Date(value))} UTC</bdi></time> : unknown;
  const label = (key: string) => key === "deployments" ? t("tenants.deployments") :
    t("shell.nav.items." + (key === "contracts" ? "collaboration-limits" : key));
  return { t, r, f, unknown, at, label, locale };
}
type Copy = Awaited<ReturnType<typeof language>>;

function Stamp({ result, copy }: { result: RecordSource; copy: Copy }) {
  const { at, r, f } = copy;
  return <footer className={s.stamp}>
    <bdi>{result.source}</bdi><span>{r("checked")} {at(result.readAt)}</span>
    {result.sourceAsOf ? <span>{f("sourceAsOf")} {at(result.sourceAsOf)} · {sourceAge(result, copy.locale)}</span> : <span>{r("unknown")}</span>}
    {result.missingSources.map(key => <bdi key={key}>{key}</bdi>)}
  </footer>;
}

function State({ result, copy, retry, subject }: { result: RecordSource; copy: Copy; retry?: string; subject?: string }) {
  const { t, r } = copy;
  const messages = {
    ok: null, empty: r("empty"), partial: result.data?.kind === "pilots" ? r("pilot") : r("more"),
    permission_limited: t("platformOverview.dataPermissionLimited"), unavailable: t("platformB.common.readUnavailable"),
    not_configured: subject ? t("platformB.controlRecords.missingPanel", { subject: r(subject) }) : r("missing"), stale: t("crossServiceReads.states.stale"), estimated: t("platformOverview.freshnessEstimated"),
  };
  return result.state === "ok" ? null : <div className={s.notice} role="status" data-read-state={result.state}>
    <strong>{messages[result.state]}</strong>
    {result.state === "unavailable" && retry && <a href={retry}>{t("sectionState.retry")}</a>}
  </div>;
}

export async function LearnerBoundary() {
  const copy = await language();
  const { r, label } = copy;
  const result = caseUnavailable();
  return <section className={s.wrap}>
    <h1>{label("learners")}</h1>
    <div className={s.panel}>
      <h2>{r("privacy")}</h2>
      <EvidencePath steps={["case", "purpose", "link"].map(key => ({ title: r(key), label: "", mark: "locked" }))} />
      <State copy={copy} result={result} subject="learners" />
      <Stamp copy={copy} result={result} />
    </div>
  </section>;
}

function stateOf(entry: Entry, { t, unknown }: Copy) {
  if ("active" in entry) return t("platformB.accessPage." + (entry.active ? "active" : "suspended"));
  const status = entry.status?.toLowerCase();
  return status && ["active", "trial", "suspended", "pending"].includes(status) ? t("tenants." + status) : status ?? unknown;
}

function Facts({ entry, billing, copy }: { entry: Entry; billing?: string; copy: Copy }) {
  const { t, f, unknown } = copy;
  const unset = t("paA.generationHealth.notConfigured");
  const facts = [[f("status"), stateOf(entry, copy)]];
  if ("role" in entry) {
    const family = platformRoleFromWire(entry.role);
    facts.push([t("settings.profile.role"), family ? t("settings.profile.roles." + family) : unknown]);
  } else {
    facts.push([t("tenants.type"), entry.type]);
    if (billing) facts.push([t("tenants.plan"), billing]);
    facts.push([t("paA.curriculumMappings.region"), unset], [f("health"), unset]);
  }
  return <dl className={s.facts}>{facts.map(([key, value]) =>
    <div key={key}><dt>{key}</dt><dd><bdi>{value}</bdi></dd></div>)}</dl>;
}

function Detail({ result, href, title, copy }: { result: RecordSource; href: string; title: string; copy: Copy }) {
  const { t, f, r, at, unknown } = copy;
  const data = result.data;
  if (!data?.items.length) return null;
  const status = f("status");
  const number = new Intl.NumberFormat(copy.locale);
  const quantity = (value: number | null) => value == null ? unknown : number.format(value);
  const c = (key: string) => t("paA.collaborationLimits." + key);
  switch (data.kind) {
    case "billing":
      return <EvidenceTable caption={title} columns={[t("schoolDeployments.subscriptionId"), t("tenants.plan"), status, r("payment")]}
        rows={data.items.map(row => [row.subscriptionId ?? r("poolOnly"), row.plan ?? unknown,
          row.status ?? unknown, row.paymentStatus ?? unknown])} />;
    case "seats":
      return <EvidenceTable caption={title} columns={[t("platformB.seats.columns.inUse"), t("serviceCost.valueStatuses.allocated"), t("platformB.provision.seatLimit")]}
        rows={data.items.map(row => [quantity(row.used), quantity(row.allocated),
          row.capMode === "unlimited" ? c("unlimited") : quantity(row.cap)])} />;
    case "contracts":
      return <>
        <EvidenceTable caption={title} columns={[c("contractId"), status]}
          rows={data.items.map(row => [
            <a key={row.id} href={withParams(href, { contract: row.id, contractCursor: data.cursor }) + "#contract-limits"}>{row.id}</a>,
            row.status,
          ])} />
        <div className={s.crumb}>
          {data.cursor && <a href={href}>{t("crossServiceReads.firstPage")}</a>}
          {data.nextCursor && <a href={withParams(href, { contractCursor: data.nextCursor }) + "#record-detail"}>{t("adminDataGrid.next")}</a>}
        </div>
      </>;
    case "limits": {
      const row = data.items[0];
      if (!row.collaborationLimitsProvisioned) return <p>{r("unprovisioned")}</p>;
      const values = row.limits;
      const provisioned = (value: number | null) => value == null ? c("unlimited") : quantity(value);
      return <EvidenceTable caption={row.contractId} columns={[f("name"), f("value")]} rows={[
        [c("parents"), provisioned(values.parentsPerLearner)],
        [c("caregivers"), provisioned(values.caregiversPerLearner)],
        [c("therapists"), provisioned(values.parentInvitedTherapistsPerLearner)],
        [c("teachers"), provisioned(values.parentInvitedTeachersPerLearner)],
        [r("districtTeachers"), provisioned(values.districtAssignedTeachers)],
        [r("districtTherapists"), provisioned(values.districtAssignedTherapists)],
      ]} />;
    }
    case "milestones": {
      const names = { observed: "Observed", attested: "Attested", blocked: "Blocked", not_started: "NotStarted" };
      const labels = data.items.map(row => ({
        title: r(row.key), label: t("schoolDeployments.milestone" + names[row.status]), mark: row.status,
      }));
      return <>
        <a href={href}>{t("tenants.deployments")}</a>
        <EvidencePath steps={labels} />
        <details className={s.alt}>
          <summary>{t("platformB.common.charts.viewTable")}</summary>
          <EvidenceTable caption={title} columns={[t("schoolDeployments.milestones"), status, f("at")]}
            rows={data.items.map((row, i) => [labels[i].title, labels[i].label,
              at(row.status === "blocked" ? row.blockerSince : row.status === "attested" ? row.attested?.at :
                row.status === "observed" ? row.observed?.at : null)])} />
        </details>
      </>;
    }
    case "deployments":
      return <EvidenceTable caption={title} columns={[title, status, t("schoolDeployments.milestones")]}
        rows={data.items.map(row => [
          <a key={row.id} href={"/platform/tenants/deployments/" + row.id}>{row.id}</a>, row.status,
          <a key={row.id} href={withParams(href, { deployment: row.id }) + "#record-detail"}>{t("schoolDeployments.open")}</a>,
        ])} />;
    case "integrations":
      return <EvidenceTable caption={title} columns={[f("providerId"), f("health"), f("freshness")]}
        rows={data.items.map(row => [row.providerId, t("crossServiceReads.states." + row.health), t("crossServiceReads.states." + row.freshness)])} />;
    case "support":
      return <EvidenceTable caption={title} columns={[t("platformB.support.columns.ticket"), status, t("platformB.support.columns.priority"), t("platformB.deal.inventory.assigned")]}
        rows={data.items.map(row => [
          <a key={row.id} href={recordHref("/platform/support", row.id, { returnTo: href })!}>{row.id}</a>,
          t("platformB.support.statuses." + (row.status === "in_progress" ? "inProgress" : row.status)),
          t("platformB.support.priorities." + row.priority), row.assigned ? f("yes") : f("no"),
        ])} />;
    case "audit":
      return <EvidenceTable caption={title} columns={[f("at"), f("action"), t("schoolDeployments.outcome"), f("basis")]}
        rows={data.items.map(row => [at(row.createdAt), row.action, row.outcomeSource === "recorded" ? unknown : row.outcome, row.outcomeSource])} />;
    default: return null;
  }
}

export async function Records({ owner, session, query }: { owner: Directory; session: PlatformSessionView; query: RecordQuery }) {
  const [model, copy] = await Promise.all([readControlRecord(session, owner, query), language()]);
  const { label, t, f, r } = copy;
  const { source, entry, panes, active, detail, limits } = model;
  const base = "/platform/" + owner;
  const from = readReturnParam(query, ["/platform"]);
  const back = from === "/platform" || from === base ? from : base;
  const list = withParams(base, { records: "1", cursor: model.cursor, from: back,
    order: owner === "tenants" && query.order === "oldest" ? "oldest" : undefined,
    size: owner === "tenants" && (query.size === "50" || query.size === "100") ? query.size : undefined });
  const paneHref = (key: string) => withParams(list, { record: entry?.id, pane: key });
  const caption = owner === "tenants" ? label(owner) : t("platformB.accessPage.operators");
  const paneLabel = (key: string) => owner === "access" ? r(key === "overview" ? "role" : "recent") : label(key);
  const rows = !entry && source.data?.kind === "directory" ? source.data : null;
  const title = active ? paneLabel(active) : caption;
  return <section className={s.wrap}>
    <div className={s.crumb}>
      <a href={entry ? list + "#row-" + entry.id : back}>{t("platformB.provision.back")}</a>
      <span aria-hidden="true">/</span><span>{caption}</span>
      {entry && <><span aria-hidden="true">/</span><bdi>{entry.id}</bdi></>}
    </div>
    <h1><bdi>{entry ? entry.name || entry.id : caption}</bdi></h1>
    <State result={source} copy={copy} retry={list} />
    {entry && owner === "tenants" && !mayManage(session, owner) && <p className={s.notice}>{r("readOnlyTenant")}</p>}
    {entry && owner === "tenants" && <Facts entry={entry} billing={detail?.data?.kind === "billing" ? detail.data.items[0]?.plan ?? copy.unknown : undefined} copy={copy} />}
    {rows && rows.items.length > 0 && <>
      <EvidenceTable caption={caption} columns={[f("name"), owner === "tenants" ? f("tenantId") : t("settings.profile.role"), f("status")]}
        rows={rows.items.map(item => [
          <a key={item.id} id={"row-" + item.id} href={recordHref(list, item.id)!}>{item.name || item.id}</a>,
          "role" in item ? item.role : item.id, stateOf(item, copy),
        ])} />
      <div className={s.crumb}>
        {rows.prevCursor && <a href={withParams(list, { cursor: rows.prevCursor })}>{t("adminDataGrid.previous")}</a>}
        {rows.nextCursor && <a href={withParams(list, { cursor: rows.nextCursor })}>{t("adminDataGrid.next")}</a>}
      </div>
    </>}
    <Stamp result={source} copy={copy} />
    {entry && active && <>
      <nav className={s.tabs} aria-label={caption}>{panes.map(key =>
        <a key={key} href={paneHref(key) + "#record-detail"} aria-current={key === active ? "page" : undefined}>{paneLabel(key)}</a>)}
      </nav>
      <section className={s.panel}>
        <h2 id="record-detail" tabIndex={-1}>{title}</h2>
        {detail ? <>
          <State result={detail} copy={copy} retry={paneHref(active)}
            subject={["overview", "seats", "billing", "contracts", "learners"].includes(active) ? active : undefined} />
          <Detail result={detail} copy={copy} href={paneHref(active)} title={title} />
          <Stamp result={detail} copy={copy} />
        </> : "role" in entry ? <Facts entry={entry} copy={copy} /> :
          <dl className={s.facts}>
            <div><dt>{f("tenantId")}</dt><dd><bdi>{entry.id}</bdi></dd></div>
            <div><dt>{t("platformB.subscriptions.dialog.licensingTier")}</dt><dd><bdi>{entry.licensingTier ?? copy.unknown}</bdi></dd></div>
            {panes.includes("billing") && <div><dt>{t("tenants.plan")}</dt>
              <dd><a href={paneHref("billing") + "#record-detail"}>{paneLabel("billing")}</a></dd></div>}
          </dl>}
        {limits && <section>
          <h2 id="contract-limits" tabIndex={-1}>{t("paA.collaborationLimits.title")}</h2>
          <State result={limits} copy={copy} retry={paneHref(active)} />
          <Detail result={limits} copy={copy} href={paneHref(active)} title={title} />
          <Stamp result={limits} copy={copy} />
        </section>}
      </section>
    </>}
  </section>;
}
