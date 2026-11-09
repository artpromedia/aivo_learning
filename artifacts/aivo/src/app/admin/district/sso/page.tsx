"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { BadgeCheck, CircleAlert, PauseCircle, PlayCircle, ShieldCheck } from "lucide-react";
import {
  addOrgSsoDomain, enforceOrgSso, enforcementGates, getOrgSso, runOrgSsoTest,
  saveOrgSsoConfig, saveOrgSsoMappings, suspendOrgSso, verifyOrgSsoDomain,
  type OrgSsoState, type SsoProtocol,
} from "@/lib/api/admin-sso";
import { StepUpDialog } from "@/components/admin/StepUpDialog";
import { CertificateStatus, CopyChip, SecretField } from "@/components/admin/SecurityFields";
import { cn } from "@/lib/cn";
import { AdminDataGrid } from "@/components/admin/ui/AdminDataGrid";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AdminUnavailablePanel } from "@/components/admin/ui/AdminStatePanels";

/**
 * ★SSO console (admin design doc 09; packet A7; journey DA-04; board 1e).
 *
 * Status header → configuration → mappings → test → enforcement → history.
 * The design's non-negotiable is LOCKOUT PREVENTION: enforcement is
 * unreachable until every gate is green — ≥1 verified domain, a passing test
 * sign-in inside 24h, ≥1 MFA'd break-glass account — and the same gates are
 * re-validated server-side by identity-svc, so this page's rendering of them
 * is an explanation, not the enforcement. Enforce and suspend both take a
 * fresh `org:sso` step-up.
 */
export default function DistrictSsoPage() {
  const t = useTranslations("admin.sso");
  const [state, setState] = React.useState<OrgSsoState | null>(null);
  const [unavailable, setUnavailable] = React.useState(false);
  const [tab, setTab] = React.useState<"config" | "mappings" | "test" | "enforcement" | "history">("config");
  const [busy, setBusy] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [stepUp, setStepUp] = React.useState<null | { action: string; run: (token: string) => Promise<void> }>(null);

  const load = React.useCallback(async () => {
    setUnavailable(false);
    const res = await getOrgSso();
    if (res.status === "success" && res.data) setState(res.data);
    else setUnavailable(true);
  }, []);
  React.useEffect(() => { void load(); }, [load]);

  if (unavailable) {
    return (
      <div>
        <Header t={t} state={null} />
        <div className="mt-6 max-w-xl">
          <AdminUnavailablePanel title={t("notConfigured")} onRetry={() => void load()} />
        </div>
      </div>
    );
  }
  if (!state) {
    return (
      <div>
        <Header t={t} state={null} />
        <AdminDataGrid<{ id: string }>
          heading={t("title")}
          columns={[]}
          state={{ status: "loading" }}
          rowName={() => t("title")}
          emptyTitle={t("title")}
        />
      </div>
    );
  }

  const gates = enforcementGates(state);
  const allGreen = gates.domain && gates.test && gates.breakGlass;
  const tabs = [
    ["config", t("tabConfiguration")],
    ["mappings", t("tabMappings")],
    ["test", t("tabTest")],
    ["enforcement", t("tabEnforcement")],
    ["history", t("tabHistory")],
  ] as const;

  return (
    <div>
      <Header t={t} state={state} />

      <div role="tablist" className="mt-5 flex flex-wrap gap-1 border-b border-default">
        {tabs.map(([key, label]) => (
          <button
            key={key}
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 text-sm font-extrabold",
              tab === key ? "border-primary text-primary" : "border-transparent text-muted hover:text-ink-2",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {notice ? (
        <p aria-live="polite" className="mt-3 rounded-xl bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-700">{notice}</p>
      ) : null}

      <div className="mt-4 max-w-3xl">
        {tab === "config" ? (
          <ConfigTab t={t} state={state} busy={busy} onSave={async (config) => {
            setBusy(true); setNotice(null);
            const res = await saveOrgSsoConfig(config);
            setBusy(false);
            if (res.status === "success") { setNotice(t("saved")); void load(); }
          }} onAddDomain={async (domain) => {
            await addOrgSsoDomain(domain); void load();
          }} onVerifyDomain={async (domain) => {
            await verifyOrgSsoDomain(domain); void load();
          }} />
        ) : null}

        {tab === "mappings" ? (
          <MappingsTab t={t} state={state} busy={busy} onSave={async (body) => {
            setBusy(true); setNotice(null);
            const res = await saveOrgSsoMappings(body);
            setBusy(false);
            if (res.status === "success") { setNotice(t("saved")); void load(); }
          }} />
        ) : null}

        {tab === "test" ? (
          <TestTab t={t} state={state} busy={busy} onRun={async () => {
            setBusy(true);
            await runOrgSsoTest();
            setBusy(false);
            void load();
          }} />
        ) : null}

        {tab === "enforcement" ? (
          <EnforcementTab
            t={t}
            state={state}
            gates={gates}
            allGreen={allGreen}
            onEnforce={(graceDays, reason) =>
              setStepUp({
                action: t("enforce"),
                run: async (token) => {
                  await enforceOrgSso({ when: "now", graceDays, reason, stepUpToken: token });
                  void load();
                },
              })
            }
            onSuspend={(reason) =>
              setStepUp({
                action: t("suspend"),
                run: async (token) => {
                  await suspendOrgSso({ reason, stepUpToken: token });
                  void load();
                },
              })
            }
          />
        ) : null}

        {tab === "history" ? (
          state.history.length === 0 ? (
            <p className="text-sm text-muted">{t("historyEmpty")}</p>
          ) : (
            <ul className="space-y-1.5">
              {state.history.map((h, i) => (
                <li key={i} className="rounded-xl border border-default bg-card px-3.5 py-2 text-xs text-ink-2">
                  <b>{h.action}</b> · {h.actor} · {h.at}
                  {h.diff ? <span className="ml-2 font-mono text-xs text-muted">{h.diff}</span> : null}
                </li>
              ))}
            </ul>
          )
        ) : null}
      </div>

      {stepUp ? (
        <StepUpDialog
          action={stepUp.action}
          scope="org:sso"
          onClose={() => setStepUp(null)}
          onVerified={async (token) => {
            const { run } = stepUp;
            setStepUp(null);
            await run(token);
          }}
        />
      ) : null}
    </div>
  );
}

function Header({ t, state }: { t: ReturnType<typeof useTranslations>; state: OrgSsoState | null }) {
  const statusChip = state ? (
    state.status === "enforced" ? { label: t("statusEnforced", { when: state.statusSince ?? "" }), cls: "bg-emerald-50 text-emerald-700", icon: ShieldCheck }
    : state.status === "grace" ? { label: t("statusGrace", { when: state.statusSince ?? "" }), cls: "bg-amber-50 text-amber-800", icon: PauseCircle }
    : state.status === "testing" ? { label: t("statusTesting"), cls: "bg-primary/10 text-primary", icon: PlayCircle }
    : { label: t("statusOff"), cls: "bg-surface text-muted", icon: CircleAlert }
  ) : null;
  const Icon = statusChip?.icon;
  return (
    <AdminPageHeader
      title={t("title")}
      description={t("subtitle")}
      actions={statusChip && Icon ? (
          <span className={cn("inline-flex items-center gap-1.5 rounded-chip px-3 py-1 text-xs font-extrabold", statusChip.cls)}>
            <Icon className="size-3.5" aria-hidden />
            {statusChip.label}
          </span>
      ) : null}
    />
  );
}

function ConfigTab({
  t, state, busy, onSave, onAddDomain, onVerifyDomain,
}: {
  t: ReturnType<typeof useTranslations>;
  state: OrgSsoState;
  busy: boolean;
  onSave: (config: { protocol: SsoProtocol; issuer?: string; clientId?: string; clientSecret?: string; metadataUrl?: string; entityId?: string }) => Promise<void>;
  onAddDomain: (domain: string) => Promise<void>;
  onVerifyDomain: (domain: string) => Promise<void>;
}) {
  const [protocol, setProtocol] = React.useState<SsoProtocol>(state.protocol);
  const [issuer, setIssuer] = React.useState(state.issuer);
  const [clientId, setClientId] = React.useState(state.clientId);
  const [secret, setSecret] = React.useState<string | null>(null);
  const [metadataUrl, setMetadataUrl] = React.useState(state.metadataUrl);
  const [newDomain, setNewDomain] = React.useState("");

  return (
    <div className="space-y-4">
      <fieldset>
        <legend className="mb-1.5 text-xs font-extrabold text-ink-2">{t("protocol")}</legend>
        <div className="flex gap-2">
          {(["oidc", "saml"] as const).map((p) => (
            <label key={p} className={cn(
              "cursor-pointer rounded-sm border px-4 py-1.5 text-sm font-extrabold uppercase",
              protocol === p ? "border-primary bg-primary/10 text-primary" : "border-default text-muted",
            )}>
              <input type="radio" name="protocol" className="sr-only" checked={protocol === p} onChange={() => setProtocol(p)} />
              {p}
            </label>
          ))}
        </div>
      </fieldset>

      {protocol === "oidc" ? (
        <>
          <label className="block">
            <span className="mb-1 block text-xs font-extrabold text-ink-2">{t("issuer")}</span>
            <input value={issuer} onChange={(e) => setIssuer(e.target.value)}
              className="w-full rounded-sm border border-default px-3.5 py-2 font-mono text-sm text-ink outline-none focus:border-primary" />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-extrabold text-ink-2">{t("clientId")}</span>
            <input value={clientId} onChange={(e) => setClientId(e.target.value)}
              className="w-full rounded-sm border border-default px-3.5 py-2 font-mono text-sm text-ink outline-none focus:border-primary" />
          </label>
          <SecretField label={t("clientSecret")} isSet={state.clientSecretSet} onReplace={(v) => setSecret(v)} />
        </>
      ) : (
        <>
          <label className="block">
            <span className="mb-1 block text-xs font-extrabold text-ink-2">{t("metadataUrl")}</span>
            <input value={metadataUrl} onChange={(e) => setMetadataUrl(e.target.value)}
              className="w-full rounded-sm border border-default px-3.5 py-2 font-mono text-sm text-ink outline-none focus:border-primary" />
          </label>
          <div className="flex flex-wrap gap-2">
            <CopyChip label={t("entityId")} value={state.entityId} />
            <CopyChip label={t("acsUrl")} value={state.acsUrl} />
          </div>
          {state.certificates.map((cert) => (
            <CertificateStatus key={cert.subject} subject={cert.subject} expiresAt={cert.expiresAt} daysLeft={cert.daysLeft} />
          ))}
        </>
      )}

      <section aria-label={t("domains")}>
        <h2 className="mb-1.5 text-sm font-extrabold text-ink">{t("domains")}</h2>
        <ul className="space-y-1.5">
          {state.domains.map((d) => (
            <li key={d.domain} className="flex flex-wrap items-center gap-2 rounded-xl border border-default bg-card px-3.5 py-2">
              <span className="font-mono text-sm font-bold text-ink">{d.domain}</span>
              {d.verified ? (
                <span className="inline-flex items-center gap-1 rounded-chip bg-emerald-50 px-2 py-0.5 text-xs font-extrabold text-emerald-700">
                  <BadgeCheck className="size-3" aria-hidden /> {t("domainVerified")}
                </span>
              ) : (
                <>
                  <span className="w-full font-mono text-xs text-muted sm:w-auto">{t("domainPending", { record: d.txtRecord })}</span>
                  <button type="button" onClick={() => void onVerifyDomain(d.domain)}
                    className="ml-auto rounded-sm border border-default px-3 py-1 text-xs font-extrabold text-ink-2 hover:bg-surface">
                    {t("verifyDomain")}
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
        <div className="mt-2 flex gap-2">
          <input value={newDomain} onChange={(e) => setNewDomain(e.target.value)} placeholder="school-district.org"
            className="w-64 rounded-sm border border-default px-3.5 py-2 font-mono text-sm text-ink outline-none focus:border-primary" />
          <button type="button" disabled={!newDomain.includes(".")}
            onClick={() => { void onAddDomain(newDomain.trim()); setNewDomain(""); }}
            className="rounded-sm border border-default px-3.5 py-1.5 text-xs font-extrabold text-ink-2 hover:bg-surface disabled:opacity-40">
            {t("addDomain")}
          </button>
        </div>
        <p className="mt-1 text-xs font-semibold text-amber-800">{t("unverifiedCantEnforce")}</p>
      </section>

      <button
        type="button"
        disabled={busy}
        onClick={() => void onSave({
          protocol,
          issuer,
          clientId,
          ...(secret ? { clientSecret: secret } : {}),
          metadataUrl,
        })}
        className="rounded-sm bg-action px-4 py-2 text-sm font-extrabold text-action-fg hover:bg-action-hover disabled:opacity-40"
      >
        {t("save")}
      </button>
    </div>
  );
}

function MappingsTab({
  t, state, busy, onSave,
}: {
  t: ReturnType<typeof useTranslations>;
  state: OrgSsoState;
  busy: boolean;
  onSave: (body: { mappings: OrgSsoState["mappings"]; defaultRole: string; unmappedPolicy: "reject" | "default" }) => Promise<void>;
}) {
  const [mappings, setMappings] = React.useState(state.mappings.map((m) => ({ ...m })));
  const [defaultRole, setDefaultRole] = React.useState(state.defaultRole);
  const [unmappedPolicy, setUnmappedPolicy] = React.useState(state.unmappedPolicy);
  const mappingRows = mappings.map((mapping) => ({ ...mapping, id: mapping.field }));

  return (
    <div className="space-y-4">
      <AdminDataGrid
        heading={t("tabMappings")}
        sourceId="district-sso-mappings"
        columns={[
          {
            key: "claim",
            label: t("mappingAttribute"),
            cardRole: "title",
            cell: (mapping) => (
              <input
                aria-label={`${t("mappingAttribute")} — ${mapping.field}`}
                value={mapping.claim}
                onChange={(e) =>
                  setMappings((rows) =>
                    rows.map((row) => (row.field === mapping.field ? { ...row, claim: e.target.value } : row)),
                  )
                }
                className="w-full rounded-sm border border-default px-2.5 py-1.5 font-mono text-xs text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
              />
            ),
          },
          {
            key: "field",
            label: t("mappingField"),
            cell: (mapping) => (
              <span className="font-bold text-ink-2">
                {mapping.field}
                {mapping.required ? <span className="ms-1 text-error" aria-hidden>*</span> : null}
              </span>
            ),
          },
        ]}
        state={{ status: "ready", rows: mappingRows }}
        rowName={(mapping) => mapping.field}
        emptyTitle={t("tabMappings")}
      />

      <label className="block max-w-xs">
        <span className="mb-1 block text-xs font-extrabold text-ink-2">{t("mappingDefaultRole")}</span>
        <select value={defaultRole} onChange={(e) => setDefaultRole(e.target.value)}
          className="w-full rounded-sm border border-default bg-card px-3 py-2 text-sm font-bold text-ink">
          <option value="teacher">teacher</option>
          <option value="school_admin">school_admin</option>
          <option value="sped_lead">sped_lead</option>
        </select>
      </label>

      <fieldset>
        <legend className="mb-1 text-xs font-extrabold text-ink-2">{t("mappingUnmappedPolicy")}</legend>
        <div className="flex gap-2">
          <label className={cn("cursor-pointer rounded-sm border px-3.5 py-1.5 text-xs font-extrabold",
            unmappedPolicy === "reject" ? "border-primary bg-primary/10 text-primary" : "border-default text-muted")}>
            <input type="radio" name="unmapped" className="sr-only" checked={unmappedPolicy === "reject"} onChange={() => setUnmappedPolicy("reject")} />
            {t("mappingReject")}
          </label>
          <label className={cn("cursor-pointer rounded-sm border px-3.5 py-1.5 text-xs font-extrabold",
            unmappedPolicy === "default" ? "border-primary bg-primary/10 text-primary" : "border-default text-muted")}>
            <input type="radio" name="unmapped" className="sr-only" checked={unmappedPolicy === "default"} onChange={() => setUnmappedPolicy("default")} />
            {t("mappingUseDefault")}
          </label>
        </div>
      </fieldset>

      <button type="button" disabled={busy} onClick={() => void onSave({ mappings, defaultRole, unmappedPolicy })}
        className="rounded-sm bg-action px-4 py-2 text-sm font-extrabold text-action-fg hover:bg-action-hover disabled:opacity-40">
        {t("save")}
      </button>
    </div>
  );
}

function TestTab({
  t, state, busy, onRun,
}: {
  t: ReturnType<typeof useTranslations>;
  state: OrgSsoState;
  busy: boolean;
  onRun: () => Promise<void>;
}) {
  const tdistrict = useTranslations("admin.district.pages");
  const test = state.lastTest;
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted">{t("testNoSession")} {t("testRequired")}</p>
      <button type="button" disabled={busy} onClick={() => void onRun()}
        className="inline-flex items-center gap-2 rounded-sm bg-action px-4 py-2 text-sm font-extrabold text-action-fg hover:bg-action-hover disabled:opacity-40">
        <PlayCircle className="size-4" aria-hidden />
        {busy ? t("testRunning") : t("runTest")}
      </button>

      {test ? (
        <div className={cn("rounded-card border p-4", test.passed ? "border-emerald-200 bg-emerald-50/50" : "border-red-200 bg-red-50/50")} aria-live="polite">
          <p className={cn("flex items-center gap-2 text-sm font-extrabold", test.passed ? "text-emerald-700" : "text-error")}>
            {test.passed ? <BadgeCheck className="size-4" aria-hidden /> : <CircleAlert className="size-4" aria-hidden />}
            {test.passed ? t("testPassed", { when: test.at }) : t("testFailed")}
          </p>
          <h3 className="mt-3 text-xs font-extrabold uppercase tracking-[0.07em] text-muted">{t("testClaims")}</h3>
          <table className="mt-1 w-full text-xs">
            <tbody>
              {test.claims.map((c) => (
                <tr key={c.name} className="border-t border-subtle">
                  <th scope="row" className="py-1 pr-3 text-left font-mono font-bold text-ink-2">{c.name}</th>
                  <td className="py-1 font-mono text-muted">{c.value}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <h3 className="mt-3 text-xs font-extrabold uppercase tracking-[0.07em] text-muted">{t("testMapped")}</h3>
          <p className="text-sm font-bold text-ink-2">{test.mappedRole ?? tdistrict("notRecorded")} · {test.mappedSchool ?? tdistrict("notRecorded")}</p>
          {test.failures.length > 0 ? (
            <ul className="mt-2 space-y-1">
              {test.failures.map((f) => (
                <li key={f.claim} className="rounded-lg bg-red-50 px-3 py-1.5 text-xs font-bold text-error">
                  <span className="font-mono">{f.claim}</span>: {f.message}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function EnforcementTab({
  t, state, gates, allGreen, onEnforce, onSuspend,
}: {
  t: ReturnType<typeof useTranslations>;
  state: OrgSsoState;
  gates: { domain: boolean; test: boolean; breakGlass: boolean };
  allGreen: boolean;
  onEnforce: (graceDays: number, reason: string) => void;
  onSuspend: (reason: string) => void;
}) {
  const [graceDays, setGraceDays] = React.useState(7);
  const [reason, setReason] = React.useState("");

  const gateRows = [
    { ok: gates.domain, label: t("gateDomain") },
    { ok: gates.test, label: t("gateTest") },
    { ok: gates.breakGlass, label: t("gateBreakGlass") },
  ];

  return (
    <div className="space-y-4">
      {/* Lockout-prevention gates — the whole point of this tab. */}
      <ul aria-label={t("tabEnforcement")} className="space-y-1.5">
        {gateRows.map((g) => (
          <li key={g.label} className={cn(
            "flex items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-bold",
            g.ok ? "border-emerald-200 bg-emerald-50/60 text-emerald-700" : "border-amber-200 bg-amber-50 text-amber-800",
          )}>
            {g.ok ? <BadgeCheck className="size-4 shrink-0" aria-hidden /> : <CircleAlert className="size-4 shrink-0" aria-hidden />}
            {g.label}
          </li>
        ))}
      </ul>
      {!allGreen ? <p className="text-xs font-bold text-amber-800">{t("gatesBlockEnforce")}</p> : null}

      <section aria-label={t("breakGlass")}>
        <h2 className="text-sm font-extrabold text-ink">{t("breakGlass")}</h2>
        <p className="text-xs text-muted">{t("breakGlassHint")}</p>
        <ul className="mt-1.5 space-y-1">
          {state.breakGlass.map((account) => (
            <li key={account.email} className="flex items-center gap-2 rounded-lg border border-default bg-card px-3 py-1.5 text-xs">
              <span className="font-mono font-bold text-ink-2">{account.email}</span>
              <span className={cn("rounded-chip px-2 py-0.5 text-xs font-extrabold", account.mfa ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-error")}>
                MFA {account.mfa
                  ? <BadgeCheck className="ms-1 inline size-3.5" aria-hidden="true" />
                  : <CircleAlert className="ms-1 inline size-3.5" aria-hidden="true" />}
              </span>
            </li>
          ))}
          {state.breakGlass.length === 0 ? (
            <li className="text-xs font-bold text-amber-800">{t("breakGlassRequired")}</li>
          ) : null}
        </ul>
      </section>

      <p className="text-sm font-bold text-ink-2">{t("impactPreview", { count: state.affectedStaff })}</p>
      <p className="rounded-xl bg-surface px-3.5 py-2 text-xs font-semibold text-ink-2">{t("lockoutCopy")}</p>

      <label className="block max-w-xs">
        <span className="mb-1 block text-xs font-extrabold text-ink-2">{t("gracePeriod")}</span>
        <select value={graceDays} onChange={(e) => setGraceDays(Number(e.target.value))}
          className="w-full rounded-sm border border-default bg-card px-3 py-2 text-sm font-bold text-ink">
          {[3, 7, 14, 30].map((d) => <option key={d} value={d}>{t("graceDays", { days: d })}</option>)}
        </select>
      </label>

      <label className="block">
        <span className="mb-1 block text-xs font-extrabold text-ink-2">{t("reasonLabel")}</span>
        <input value={reason} onChange={(e) => setReason(e.target.value)}
          className="w-full max-w-md rounded-sm border border-default px-3.5 py-2 text-sm text-ink outline-none focus:border-primary" />
      </label>

      <div className="flex flex-wrap gap-2">
        {state.status !== "enforced" ? (
          <button
            type="button"
            disabled={!allGreen || reason.trim().length < 5}
            onClick={() => onEnforce(graceDays, reason.trim())}
            className="inline-flex items-center gap-2 rounded-sm bg-action px-4 py-2 text-sm font-extrabold text-action-fg hover:bg-action-hover disabled:opacity-40"
          >
            <ShieldCheck className="size-4" aria-hidden />
            {t("enforce")}
          </button>
        ) : null}
        {state.status === "enforced" ? (
          <button
            type="button"
            disabled={reason.trim().length < 5}
            onClick={() => onSuspend(reason.trim())}
            className="inline-flex items-center gap-2 rounded-sm border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-extrabold text-amber-900 hover:bg-amber-100 disabled:opacity-40"
            title={t("suspendHint")}
          >
            <PauseCircle className="size-4" aria-hidden />
            {t("suspend")}
          </button>
        ) : null}
      </div>
    </div>
  );
}
