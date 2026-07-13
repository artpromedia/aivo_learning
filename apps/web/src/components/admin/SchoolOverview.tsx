"use client";

import * as React from "react";
import { Upload, Link2, Check } from "lucide-react";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import type { SchoolOverview as SchoolOverviewData } from "@/lib/api";
import type { Result, Role } from "@/lib/contracts/types";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { Modal } from "@/components/primitives/Modal";
import { Button } from "@/components/primitives/Button";
import { useToast } from "@/components/primitives/Toast";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { AdminAccountMenu } from "./AdminAccountMenu";

const KPI_COLOR = ["text-primary", "text-teal-600", "text-sky-500", "text-amber-600"];
const SUPPORT_COLORS = ["#7C3AED", "#0EA5E9", "#F59E0B", "#10B981", "#EF4444"];

// Backend class status (snake_case) → localized classStatus key (camelCase) + tone.
const STATUS_MAP: Record<string, { key: string | null; cls: string }> = {
  on_track: { key: "onTrack", cls: "bg-emerald-50 text-emerald-600" },
  at_risk: { key: "atRisk", cls: "bg-amber-50 text-amber-700" },
  needs_support: { key: "needsSupport", cls: "bg-red-50 text-error" },
  no_data: { key: null, cls: "bg-slate-50 text-muted" },
};

const SIS_PROVIDERS = [
  { id: "clever", name: "Clever", authType: "oauth2" },
  { id: "classlink", name: "ClassLink", authType: "oauth2" },
  { id: "powerschool", name: "PowerSchool", authType: "credentials" },
] as const;

const IMPORT_SOURCES = [
  { id: "csv", name: "OneRoster CSV" },
  { id: "clever", name: "Clever sync" },
  { id: "sftp", name: "SFTP drop" },
] as const;

type SchoolClass = SchoolOverviewData["classes"][number];

const fmt = (n: number) => n.toLocaleString();
const masteryLabel = (m: number | null) => (m === null ? "—" : `${m}% mastery`);

/**
 * School admin landing console. Every figure is REAL, fetched from the
 * school-scoped `GET /admin/schools/:id/overview` endpoint (admin-svc
 * school-overview) for the caller's own school id. SIS connect + roster import
 * remain live actions for principals. No mock/i18n fixture data.
 *
 * Renders for two roles:
 * - `school_admin` (principal / general school administrator) — full surface.
 * - `sped_lead` (school-scoped SPED administrator) — SPED-relevant cards only.
 *   SIS connect, roster import, and the all-classes drill-down are hidden so a
 *   SPED lead doesn't surface a principal-only action they cannot authorize.
 *   The backend remains the security boundary — this is a UX-layer narrowing
 *   (section 2.4 of the admin-review plan).
 */
export function SchoolOverview({
  schoolId,
  role = "school_admin",
}: {
  schoolId: string | null;
  role?: Role;
}) {
  const t = useTranslations("admin.school");
  const tcol = useTranslations("admin.cols");
  const tc = useTranslations("common");
  const isSped = role === "sped_lead";

  const overview = useResult<SchoolOverviewData>(
    () =>
      schoolId
        ? api.getSchoolOverview(schoolId)
        : Promise.resolve({
            status: "error",
            error: { code: "NO_TENANT", message: "No school context", ref: "AIVO-NO-TENANT" },
          } satisfies Result<SchoolOverviewData>),
    [schoolId],
  );

  const [sisOpen, setSisOpen] = React.useState(false);
  const [sisConnected, setSisConnected] = React.useState<string | null>(null);
  const [importOpen, setImportOpen] = React.useState(false);
  const [importQueued, setImportQueued] = React.useState(false);
  const [classesOpen, setClassesOpen] = React.useState(false);

  const statusLabel = (status: string): string => {
    const m = STATUS_MAP[status] ?? STATUS_MAP.no_data;
    return m.key ? t(`classStatus.${m.key}`) : "No data";
  };

  // Prefer the REAL school name from the school-scoped overview payload; fall
  // back to a generic, non-identifying workspace label until it resolves (or if
  // it errors) — never a seeded demo school name.
  const schoolName =
    overview.status === "success" && overview.data ? overview.data.schoolName?.trim() || null : null;
  const scopeName = schoolName ?? (isSped ? t("scopeNameSped") : t("scopeName"));
  const headerTitle = isSped ? t("titleSped") : t("title");
  const headerSub = isSped ? t("subSped") : t("sub");

  const header = (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
      <div>
        <div className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-primary">{scopeName}</div>
        <h1 className="font-heading text-[28px] font-bold text-ink">{headerTitle}</h1>
        <div className="text-sm text-muted-faint">{headerSub}</div>
      </div>
      <div className="flex flex-wrap items-center gap-2.5">
        {!isSped && (
          <>
            <button
              type="button"
              onClick={() => setSisOpen(true)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-[11px] border px-4 py-2.5 text-[13px] font-extrabold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                sisConnected ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-default bg-card text-primary hover:bg-surface",
              )}
            >
              {sisConnected ? <Check className="size-4" aria-hidden /> : <Link2 className="size-4" aria-hidden />}
              {sisConnected ? `Connected · ${sisConnected}` : "Connect SIS"}
            </button>
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-[11px] bg-primary px-4 py-2.5 text-[13px] font-extrabold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              <Upload className="size-4" aria-hidden /> Import roster
            </button>
          </>
        )}
        <AdminAccountMenu workspaceName={scopeName} />
      </div>
    </div>
  );

  if (overview.status === "loading") {
    return <div>{header}<Loading label={tc("states.loading")} /></div>;
  }
  if (overview.status === "error") {
    return (
      <div>
        {header}
        {schoolId ? (
          <ErrorState
            onRetry={overview.reload}
            retryLabel={tc("actions.tryAgain")}
            helpLabel={tc("actions.getHelp")}
          />
        ) : (
          <EmptyState title={headerTitle} body={headerSub} />
        )}
        {!isSped && (
          <>
            <ConnectSisModal open={sisOpen} onClose={() => setSisOpen(false)} onConnected={(name) => { setSisConnected(name); setSisOpen(false); }} />
            <ImportRosterModal open={importOpen} onClose={() => setImportOpen(false)} onStarted={() => { setImportQueued(true); setImportOpen(false); }} />
          </>
        )}
      </div>
    );
  }

  const d = overview.data;
  if (!d) {
    return (
      <div>
        {header}
        <ErrorState onRetry={overview.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
      </div>
    );
  }
  const support = d.supportBreakdown.map((s, i) => ({
    label: s.label,
    count: s.count,
    color: SUPPORT_COLORS[i % SUPPORT_COLORS.length],
    pct: Math.round((s.count / Math.max(1, d.counts.learners)) * 100),
  }));
  const kpis = [
    { label: t("kpi.learners"), value: fmt(d.counts.learners), sub: d.newLearners30d > 0 ? `+${fmt(d.newLearners30d)}` : null },
    { label: t("kpi.classes"), value: fmt(d.counts.classes), sub: d.newClasses30d > 0 ? `+${fmt(d.newClasses30d)}` : null },
    { label: t("kpi.completion"), value: `${d.completionRate}%`, sub: null },
    { label: t("kpi.iep"), value: fmt(d.activeIepGoals), sub: null },
  ];
  const topClasses = d.classes.slice(0, 6);

  return (
    <div>
      {header}

      {!isSped && importQueued && (
        <div className="mb-5 flex items-center gap-2 rounded-[12px] border border-emerald-200 bg-emerald-50 px-4 py-3 text-[13px] font-bold text-emerald-700" role="status">
          <Check className="size-4" aria-hidden /> Import started — students will appear as the roster sync completes.
        </div>
      )}

      <div className="mb-5 grid grid-cols-2 gap-3.5 xl:grid-cols-4">
        {kpis.map((k, i) => (
          <div key={k.label} className="rounded-[16px] border border-default bg-card p-[18px]">
            <div className="text-xs font-extrabold text-muted">{k.label}</div>
            <div className={cn("mt-1 font-heading text-[26px] font-bold", KPI_COLOR[i])}>{k.value}</div>
            {k.sub && <div className="text-[11.5px] font-bold text-emerald-600">{k.sub}</div>}
          </div>
        ))}
      </div>

      <div className="mb-5 grid gap-5 lg:grid-cols-[1fr_1fr]">
        {/* support breakdown — real functioning-level distribution */}
        <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
          <div className="font-heading text-base font-bold text-ink">{t("supportTitle")}</div>
          <p className="mb-3.5 text-[13px] text-muted-faint">{t("supportSub")}</p>
          {support.length === 0 ? (
            <p className="py-6 text-center text-[13px] text-muted-faint">—</p>
          ) : (
            <div className="flex flex-col gap-3.5">
              {support.map((s) => (
                <div key={s.label}>
                  <div className="mb-1 flex justify-between text-[13px]">
                    <span className="font-bold text-ink">{s.label}</span>
                    <span className="font-extrabold" style={{ color: s.color }}>{fmt(s.count)}</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-[#F1ECE2]"><div className="h-full rounded-full" style={{ width: `${s.pct}%`, background: s.color }} /></div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* classes — real */}
        <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div className="font-heading text-base font-bold text-ink">{t("classesTitle")}</div>
            {d.classes.length > topClasses.length && (
              <button type="button" onClick={() => setClassesOpen(true)} className="text-[13px] font-extrabold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                {t("viewAllClasses")}
              </button>
            )}
          </div>
          {topClasses.length === 0 ? (
            <p className="py-6 text-center text-[13px] text-muted-faint">—</p>
          ) : (
            <>
              <div className="grid grid-cols-[1.4fr_1fr_0.7fr] gap-2 border-b border-subtle py-2.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
                <span>{tcol("classCol")}</span><span>{tcol("teacher")}</span><span>{tcol("status")}</span>
              </div>
              {topClasses.map((c) => (
                <div key={c.id} className="grid grid-cols-[1.4fr_1fr_0.7fr] items-center gap-2 border-b border-subtle py-2.5 last:border-0">
                  <div>
                    <div className="text-[13px] font-extrabold text-ink">{c.name}</div>
                    <div className="text-[11px] text-muted-faint">{fmt(c.learners)} · {masteryLabel(c.avgMastery)}</div>
                  </div>
                  <span className="truncate text-[12.5px] text-muted-strong">{c.teacherName ?? "—"}</span>
                  <span className={cn("justify-self-start rounded-pill px-2 py-0.5 text-[10.5px] font-extrabold", (STATUS_MAP[c.status] ?? STATUS_MAP.no_data).cls)}>{statusLabel(c.status)}</span>
                </div>
              ))}
            </>
          )}
        </div>
      </div>

      {!isSped && (
        <>
          <ConnectSisModal open={sisOpen} onClose={() => setSisOpen(false)} onConnected={(name) => { setSisConnected(name); setSisOpen(false); }} />
          <ImportRosterModal open={importOpen} onClose={() => setImportOpen(false)} onStarted={() => { setImportQueued(true); setImportOpen(false); }} />
        </>
      )}
      <AllClassesModal open={classesOpen} onClose={() => setClassesOpen(false)} classes={d.classes} t={t} tcol={tcol} statusLabel={statusLabel} />
    </div>
  );
}

function ConnectSisModal({ open, onClose, onConnected }: { open: boolean; onClose: () => void; onConnected: (name: string) => void }) {
  const { toast } = useToast();
  const [provider, setProvider] = React.useState<(typeof SIS_PROVIDERS)[number]>(SIS_PROVIDERS[0]);
  const [busy, setBusy] = React.useState(false);
  const [serverUrl, setServerUrl] = React.useState("");
  const [accessToken, setAccessToken] = React.useState("");

  const connect = async () => {
    if (provider.authType === "credentials" && (!serverUrl.trim() || !accessToken.trim())) {
      toast("PowerSchool server URL and access token are required", { tone: "error" });
      return;
    }
    setBusy(true);
    const input =
      provider.authType === "credentials"
        ? {
            credentials: { accessToken: accessToken.trim() },
            config: { powerschoolUrl: serverUrl.trim() },
          }
        : {};
    const result = await api.connectIntegration(provider.id, input);
    setBusy(false);
    if (result.status !== "success" || !result.data) {
      toast(result.error?.message || "Could not connect SIS", { tone: "error" });
      return;
    }
    const connection = result.data;
    if (connection.authorizationUrl) {
      window.location.assign(connection.authorizationUrl);
      return;
    }
    if (!connection.connected) {
      toast("The provider did not confirm the connection", { tone: "error" });
      return;
    }
    toast(`Connected to ${provider.name}`, { tone: "success" });
    onConnected(provider.name);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Connect SIS"
      description="Pick your student information system to sync rosters and identities."
      footer={
        <>
          <Button variant="primary" shape="rounded" fullWidth onClick={connect} disabled={busy}>Connect</Button>
          <Button variant="ghost" shape="rounded" fullWidth onClick={onClose}>Cancel</Button>
        </>
      }
    >
      <div className="flex flex-wrap gap-2">
        {SIS_PROVIDERS.map((p) => {
          const active = p.id === provider.id;
          return (
            <button
              key={p.id}
              type="button"
              aria-pressed={active}
              onClick={() => setProvider(p)}
              className={cn(
                "rounded-pill border px-3.5 py-2 text-[13px] font-extrabold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                active ? "border-primary bg-primary text-white" : "border-default bg-card text-muted-strong hover:bg-surface",
              )}
            >
              {p.name}
            </button>
          );
        })}
      </div>
      {provider.authType === "credentials" && (
        <div className="mt-4 grid gap-3">
          <label className="grid gap-1 text-[12px] font-bold text-muted-strong">
            PowerSchool server URL
            <input
              type="url"
              required
              autoComplete="url"
              placeholder="https://district.powerschool.com"
              value={serverUrl}
              onChange={(event) => setServerUrl(event.target.value)}
              className="rounded-[10px] border border-default bg-card px-3 py-2 text-[13px] text-ink"
            />
          </label>
          <label className="grid gap-1 text-[12px] font-bold text-muted-strong">
            Access token
            <input
              type="password"
              required
              autoComplete="off"
              value={accessToken}
              onChange={(event) => setAccessToken(event.target.value)}
              className="rounded-[10px] border border-default bg-card px-3 py-2 text-[13px] text-ink"
            />
          </label>
          <p className="text-[11px] text-muted-faint">
            The token is sent directly to the integration service and stored encrypted.
          </p>
        </div>
      )}
    </Modal>
  );
}

function ImportRosterModal({ open, onClose, onStarted }: { open: boolean; onClose: () => void; onStarted: () => void }) {
  const { toast } = useToast();
  const [source, setSource] = React.useState<(typeof IMPORT_SOURCES)[number]>(IMPORT_SOURCES[0]);
  const [busy, setBusy] = React.useState(false);

  const start = async () => {
    setBusy(true);
    const result = await api.runRosterSync(source.id);
    setBusy(false);
    if (result.status !== "success") {
      toast("Could not start import", { tone: "error" });
      return;
    }
    toast(`Import started from ${source.name}`, { tone: "success" });
    onStarted();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Import roster"
      description="Choose where to import students from, then start the import."
      footer={
        <>
          <Button variant="primary" shape="rounded" fullWidth onClick={start} disabled={busy}>Start import</Button>
          <Button variant="ghost" shape="rounded" fullWidth onClick={onClose}>Cancel</Button>
        </>
      }
    >
      <div className="flex flex-col gap-2">
        {IMPORT_SOURCES.map((s) => {
          const active = s.id === source.id;
          return (
            <button
              key={s.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setSource(s)}
              className={cn(
                "flex items-center justify-between gap-2 rounded-[12px] border px-3.5 py-3 text-left text-[13.5px] font-extrabold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                active ? "border-primary bg-primary/5 text-ink" : "border-default bg-card text-muted-strong hover:bg-surface",
              )}
            >
              {s.name}
              {active && <Check className="size-4 text-primary" aria-hidden />}
            </button>
          );
        })}
      </div>
    </Modal>
  );
}

function AllClassesModal({
  open, onClose, classes, t, tcol, statusLabel,
}: {
  open: boolean;
  onClose: () => void;
  classes: SchoolClass[];
  t: ReturnType<typeof useTranslations>;
  tcol: ReturnType<typeof useTranslations>;
  statusLabel: (status: string) => string;
}) {
  return (
    <Modal open={open} onClose={onClose} size="lg" title={t("classesTitle")} description={t("sub")}>
      <div className="grid grid-cols-[1.4fr_1fr_0.6fr_0.6fr_0.8fr] gap-2 border-b border-subtle pb-2 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
        <span>{tcol("classCol")}</span><span>{tcol("teacher")}</span><span>{t("kpi.learners")}</span><span>IEP</span><span>{tcol("status")}</span>
      </div>
      <div className="max-h-[52vh] overflow-y-auto">
        {classes.map((c) => (
          <div key={c.id} className="grid grid-cols-[1.4fr_1fr_0.6fr_0.6fr_0.8fr] items-center gap-2 border-b border-subtle py-2.5 last:border-0">
            <div>
              <div className="text-[13px] font-extrabold text-ink">{c.name}</div>
              <div className="text-[11px] text-muted-faint">{masteryLabel(c.avgMastery)}</div>
            </div>
            <span className="truncate text-[12.5px] text-muted-strong">{c.teacherName ?? "—"}</span>
            <span className="text-[12.5px] font-bold text-ink">{fmt(c.learners)}</span>
            <span className="text-[12.5px] text-muted-strong">{fmt(c.iepLearners)}</span>
            <span className={cn("justify-self-start rounded-pill px-2 py-0.5 text-[10.5px] font-extrabold", (STATUS_MAP[c.status] ?? STATUS_MAP.no_data).cls)}>{statusLabel(c.status)}</span>
          </div>
        ))}
      </div>
    </Modal>
  );
}
