"use client";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { z } from "zod";
import type { StaffSessionSummary } from "@aivo/admin-contracts";
import { api, StaffError, type Me, type Row } from "@/components/workforce/api";
import { short, time } from "@/components/workforce/shared";
import { EvidenceTable } from "./graphics";
import s from "./records.module.css";

const uuid = z.string().uuid();
const stamp = z.string().datetime({ offset: true });
const target = z.object({ staffId: uuid, enabled: z.boolean() });
const assignment = z.object({
  role_id: z.string(), scope_keys: z.array(z.string()), starts_at: stamp, ends_at: stamp.nullable(), revoked_at: stamp.nullable(),
});
const login = z.object({
  sessionRef: uuid, lastSeen: stamp, expiresAt: stamp, state: z.enum(["active", "expired", "revoked"]),
}) satisfies z.ZodType<Pick<StaffSessionSummary, "sessionRef" | "lastSeen" | "expiresAt" | "state">>;
const event = z.object({
  actorRef: uuid, action: z.string().regex(/^[a-z0-9._:/-]{1,160}$/i),
  outcome: z.enum(["allowed", "denied", "failed"]), time: stamp,
});
const panes = ["role", "grants", "sessions", "recent"] as const;
type Pane = typeof panes[number];

export function workforcePanes(me: Me, id: string): Pane[] {
  const has = (key: string) => me.permissions.includes(key);
  if (!uuid.safeParse(id).success || me.activeRole !== "sys" || !me.scopeKeys.includes("platform") || !has("staff.view")) return [];
  return panes.filter(key => {
    if (key === "role") return true;
    if (key === "grants") return has("assignments.view");
    if (key === "sessions") return has("sessions.view") && (me.staffId === id || me.scopeKeys.includes("staff:" + id));
    return has("auditEvents.view");
  });
}

type Read = {
  key: string;
  result?: { columns: string[]; rows: string[][]; partial: boolean; readAt: string };
  error?: "denied" | "unavailable";
};

// Keep the existing workforce gateway responsible for live staff and audit mandates.
// Select a pane before fetching. A change of target, scope or revision invalidates the projection.
export function WorkforceRecord({ me, person, version }: { me: Me; person: Row; version: number }) {
  const t = useTranslations("platformB.controlRecords");
  const c = useTranslations("platformB.common");
  const [pane, change] = useState<Pane>("role");
  const [page, setPage] = useState<Read>({ key: "" });
  const [refresh, reload] = useState(0);
  const verified = target.safeParse(person);
  const id = verified.success ? verified.data.staffId : "";
  const permitted = workforcePanes(me, id);
  const active = permitted.includes(pane) ? pane : "role";
  const key = [id, version, active, refresh].join(".");
  const path = active === "grants" ? "staff/" + id + "/assignments" :
    active === "sessions" ? "auth/sessions?owner=" + id :
      active === "recent" ? "audit/events?actorId=" + id : null;
  const source = active === "sessions" ? "identity-svc.API085" : active === "recent" ? "audit-svc.API026" :
    active === "grants" ? "identity-svc.API016" : "identity-svc.API011";
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    const { signal } = controller;
    let serial = 0;
    async function load() {
      const request = ++serial;
      if (!path) return;
      try {
        const body = await api<unknown>(path, "GET", undefined, undefined, signal);
        if (signal.aborted || request !== serial) return;
        const readAt = new Date().toISOString();
        const result = (() => {
          if (active === "sessions") {
            const { items, nextCursor } = z.object({ items: z.array(login), nextCursor: uuid.nullable() }).parse(body);
            return { readAt, partial: !!nextCursor, columns: [t("sessions"), t("seen"), t("end"), c("featureFlags.state")],
              rows: items.map(row => [short(row.sessionRef), time(row.lastSeen), time(row.expiresAt),
                row.state === "revoked" ? t("revoked") : c("statuses." + row.state)]) };
          }
          if (active === "recent") {
            const { items, nextCursor } = z.object({ items: z.array(event.extend({ actorRef: z.literal(id) })), nextCursor: z.string().nullable() }).parse(body);
            return { readAt, partial: !!nextCursor, columns: [t("recent"), t("seen"), c("featureFlags.state")],
              rows: items.map(row => [row.action, time(row.time), row.outcome]) };
          }
          const { items } = z.object({ items: z.array(assignment).max(100) }).parse(body);
          return { readAt, partial: items.length === 100, columns: [t("role"), t("scope"), t("start"), t("end"), t("revoked")],
            rows: items.map(row => [row.role_id, row.scope_keys.join(", "), time(row.starts_at),
              row.ends_at ? time(row.ends_at) : c("unknown"), row.revoked_at ? time(row.revoked_at) : c("no")]) };
        })();
        setPage({ key, result });
      } catch (error) {
        if (!signal.aborted && request === serial) setPage({ key, error: error instanceof StaffError && [401, 403, 404].includes(error.status) ? "denied" : "unavailable" });
      }
    }
    void load();
    const timer = setInterval(() => { setPage({ key: "" }); void load(); }, 30000);
    return () => { controller.abort(); clearInterval(timer); };
  }, [key, path, id, active, c, t]);
  if (!verified.success || !permitted.length) return null;
  const current = page.key === key ? page : null;
  const controls = current?.error === "denied" ? permitted.filter(option => option !== active) : permitted;
  const result = current?.result;
  return <div className={s.wrap}>
    <h2><bdi>{id}</bdi></h2>
    <div className={s.tabs} role="group" aria-label={t("records")}>
      {controls.map(option => <button type="button" key={option} aria-pressed={option === active}
        onClick={() => { setPage({ key: "" }); change(option); reload(value => value + 1); }}>{t(option)}</button>)}
    </div>
    <div aria-live="polite" className={s.panel}>
      {active === "role" ? <strong>{c(verified.data.enabled ? "statuses.active" : "statuses.suspended")}</strong> :
        current?.error ? <p>{current.error === "denied" ? c("unavailable") : c("readUnavailable")}</p> :
          !result ? c("loading") : <>
            {result.partial && <p>{t("more")}</p>}
            {active === "grants" && result.rows.length > 0 && <ul className={s.grants} aria-hidden="true">
              {result.rows.map(([role, , start, end, revoked], index) => <li key={index}>
                <strong>{role}</strong>
                <span>{start}</span>
                <svg viewBox="0 0 128 32" focusable="false" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M15 16H112" strokeDasharray={end === c("unknown") ? "3 3" : undefined} />
                  <circle cx="10" cy="16" r="5" fill="currentColor" />
                  {revoked !== c("no") ? <path d="M110 9l14 14m-14 0l14-14"/> :
                    end === c("unknown") ? <path d="M111 10l7 6-7 6" /> : <circle cx="117" cy="16" r="5" />}
                </svg>
                <span>{revoked !== c("no") ? t("revoked") + " · " + revoked : end}</span>
              </li>)}
            </ul>}
            {result.rows.length ? <EvidenceTable caption={t(active)} columns={result.columns} rows={result.rows} /> : <p>{t("empty")}</p>}
          </>}
      <footer className={s.stamp}>
        <bdi>{source}</bdi>{result && <span>{t("checked")} {time(result.readAt)}</span>}<span>{t("unknown")}</span>
      </footer>
    </div>
  </div>;
}
