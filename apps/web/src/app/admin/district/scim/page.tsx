"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { BadgeCheck, CircleAlert, KeyRound, Siren, XCircle } from "lucide-react";
import {
  getOrgScim, issueScimToken, listScimActivity, resolveScimGroup,
  revokeScimToken, rotateScimToken,
  type OrgScimState, type ScimActivityPage, type ScimTokenRow, type ScimTokenScope,
} from "@/lib/api/admin-scim";
import { StepUpDialog } from "@/components/admin/StepUpDialog";
import { OneTimeSecretDisplay, CopyChip } from "@/components/admin/SecurityFields";
import { cn } from "@/lib/cn";
import { DialogTrap } from "@aivo/overlay-kit";
import { AdminDataGrid } from "@/components/admin/ui/AdminDataGrid";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AdminUnavailablePanel } from "@/components/admin/ui/AdminStatePanels";

/**
 * ★SCIM console (admin design doc 09; packet A8; journey DA-05; board 1f).
 *
 * Tokens · Activity · Groups · Diagnostics, over admin-svc's real endpoints.
 * The design's non-negotiable is PLAINTEXT ONCE: a token's value exists in
 * exactly one response — the issue/rotate call — and is shown through
 * OneTimeSecretDisplay (blur-until-reveal, copy-confirm before continue).
 * Every list view carries prefix + fingerprint only; the acceptance map's
 * DA-05 API test asserts the GET never returns plaintext. Issue, rotate and
 * revoke all take a fresh `org:scim` step-up (forwarded as x-step-up-token);
 * emergency revoke is immediate, loud, and separately audited.
 *
 * No History tab: token lifecycle and mapping changes already surface on the
 * Activity tab (the SCIM_* audit trail); an actor-attributed history endpoint
 * does not exist yet, and a tab that could never fill is an inert surface.
 */

/** The SCIM 2.0 core schemas identity-svc serves under /scim/v2 (RFC 7643). */
const SCIM_SCHEMAS = [
  "urn:ietf:params:scim:schemas:core:2.0:User",
  "urn:ietf:params:scim:schemas:core:2.0:Group",
] as const;

export default function DistrictScimPage() {
  const t = useTranslations("admin.scim");
  const tdistrict = useTranslations("admin.district.pages");
  const [state, setState] = React.useState<OrgScimState | null>(null);
  const [unavailable, setUnavailable] = React.useState(false);
  const [tab, setTab] = React.useState<"tokens" | "activity" | "groups" | "diagnostics">("tokens");
  const [activity, setActivity] = React.useState<ScimActivityPage | null>(null);
  const [activityLoading, setActivityLoading] = React.useState(false);
  const [activityFailed, setActivityFailed] = React.useState(false);
  const [oneTime, setOneTime] = React.useState<string | null>(null);
  const [stepUp, setStepUp] = React.useState<null | { action: string; run: (token: string) => Promise<void> }>(null);
  const [issueOpen, setIssueOpen] = React.useState(false);

  const load = React.useCallback(async () => {
    setUnavailable(false);
    const res = await getOrgScim();
    if (res.status === "success" && res.data) setState(res.data);
    else setUnavailable(true);
  }, []);
  React.useEffect(() => { void load(); }, [load]);

  React.useEffect(() => {
    if (tab !== "activity" || activity !== null || activityLoading || activityFailed) return;
    setActivityLoading(true);
    void listScimActivity().then((res) => {
      if (res.status === "success" && res.data) setActivity(res.data);
      else setActivityFailed(true);
    }).finally(() => setActivityLoading(false));
  }, [tab, activity, activityLoading, activityFailed]);

  const retryActivity = () => {
    setActivity(null);
    setActivityFailed(false);
    setActivityLoading(false);
  };

  const loadOlderActivity = () => {
    const cursor = activity?.nextCursor;
    if (!cursor) return;
    void listScimActivity(cursor).then((res) => {
      if (res.status !== "success" || !res.data) return;
      const page = res.data;
      setActivity((prev) =>
        prev ? { rows: [...prev.rows, ...page.rows], nextCursor: page.nextCursor } : page,
      );
    });
  };

  if (unavailable) {
    return (
      <div>
        <AdminPageHeader title={t("title")} />
        <div className="mt-6 max-w-xl"><AdminUnavailablePanel title={t("notConfigured")} onRetry={() => void load()} /></div>
      </div>
    );
  }
  if (!state) {
    return (
      <div>
        <AdminPageHeader title={t("title")} />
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

  const tabs = [
    ["tokens", t("tabTokens")], ["activity", t("tabActivity")], ["groups", t("tabGroups")],
    ["diagnostics", t("tabDiagnostics")],
  ] as const;

  return (
    <div>
      <AdminPageHeader
        title={t("title")}
        description={t("subtitle")}
        actions={
          <span className="rounded-chip bg-surface px-3 py-1 text-xs font-bold text-muted">
            {state.lastSyncAt ? t("lastSync", { when: state.lastSyncAt }) : t("neverSynced")}
          </span>
        }
      />

      <div role="tablist" className="mt-5 flex flex-wrap gap-1 border-b border-default">
        {tabs.map(([key, label]) => (
          <button key={key} role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
            className={cn("-mb-px border-b-2 px-3 py-2 text-sm font-extrabold",
              tab === key ? "border-primary text-primary" : "border-transparent text-muted hover:text-ink-2")}>
            {label}
          </button>
        ))}
      </div>

      <div className="mt-4 max-w-3xl">
        {oneTime ? (
          <div className="mb-4">
            <OneTimeSecretDisplay plaintext={oneTime} onDone={() => { setOneTime(null); void load(); }} />
          </div>
        ) : null}

        {tab === "tokens" ? (
          <div className="space-y-3">
            <button type="button" onClick={() => setIssueOpen(true)}
              className="inline-flex items-center gap-2 rounded-sm bg-action px-4 py-2 text-sm font-extrabold text-action-fg hover:bg-action-hover">
              <KeyRound className="size-4" aria-hidden /> {t("issueToken")}
            </button>

            <AdminDataGrid
              heading={t("tabTokens")}
              columns={[{
                key: "token",
                label: t("tabTokens"),
                cardRole: "title",
                cell: (token) => (
                  <TokenRow
                    t={t}
                    notRecorded={tdistrict("notRecorded")}
                    token={token}
                    onRotate={(overlapDays) =>
                      setStepUp({
                        action: t("rotate"),
                        run: async (grant) => {
                          const res = await rotateScimToken(token.id, { overlapDays, stepUpToken: grant });
                          if (res.status === "success" && res.data) setOneTime(res.data.plaintext);
                        },
                      })
                    }
                    onRevoke={(reason, emergency) =>
                      setStepUp({
                        action: emergency ? t("emergencyRevoke") : t("revoke"),
                        run: async (grant) => {
                          await revokeScimToken(token.id, { reason, emergency, stepUpToken: grant });
                          void load();
                        },
                      })
                    }
                  />
                ),
              }]}
              state={{ status: "ready", rows: state.tokens }}
              onRetry={() => void load()}
              rowName={(token) => token.name}
              emptyTitle={t("noTokens")}
            />
          </div>
        ) : null}

        {tab === "activity" ? (
          <AdminDataGrid
            heading={t("tabActivity")}
            columns={[
              { key: "kind", label: t("tabActivity"), cardRole: "title", cell: (row) => row.kind },
              { key: "subject", label: t("tabActivity"), cell: (row) => row.subject },
              {
                key: "outcome",
                label: t("statusActive"),
                cardRole: "badge",
                cell: (row) => row.outcome === "ok" ? <BadgeCheck className="size-3.5 text-emerald-600" aria-hidden /> : row.outcome === "failed" ? <CircleAlert className="size-3.5 text-error" aria-hidden /> : <XCircle className="size-3.5 text-muted" aria-hidden />,
              },
              { key: "at", label: t("tokenCreated"), cell: (row) => row.at },
              { key: "detail", label: t("tokenScope"), cell: (row) => row.errorClass ?? row.skippedWhy ?? "" },
            ]}
            state={activityLoading ? { status: "loading" } : activityFailed ? { status: "error" } : { status: "ready", rows: activity?.rows ?? [] }}
            rowName={(row) => `${row.kind} ${row.subject}`}
            onRetry={retryActivity}
            emptyTitle={t("activityEmpty")}
            footer={activity?.nextCursor ? (
              <button type="button" onClick={loadOlderActivity} className="rounded-sm border border-default px-3 py-1.5 text-xs font-extrabold text-ink-2 hover:bg-surface">
                {t("activityLoadMore")}
              </button>
            ) : null}
          />
        ) : null}

        {tab === "groups" ? (
          <AdminDataGrid
            heading={t("tabGroups")}
            columns={[
              { key: "name", label: t("tabGroups"), cardRole: "title", cell: (group) => group.displayName },
              { key: "reason", label: t("notConfigured"), cell: (group) => group.reason },
              { key: "members", label: t("tabGroups"), align: "end", cell: (group) => t("affected", { count: group.memberCount }) },
            ]}
            state={{ status: "ready", rows: state.unmappedGroups }}
            rowName={(group) => group.displayName}
            emptyTitle={t("groupsEmpty")}
            rowActions={(group) => (
              <button type="button" onClick={() => void resolveScimGroup(group.id).then(() => void load())}
                className="rounded-sm bg-action px-3 py-1 text-xs font-extrabold text-action-fg hover:bg-action-hover">
                {t("resolve")}
              </button>
            )}
          />
        ) : null}

        {tab === "diagnostics" ? (
          <div className="space-y-3">
            {/* /scim/v2 is a PATH: the host is the organization's identity
                endpoint, which the browser cannot know reliably — so no
                absolute URL is invented here. */}
            <div className="flex flex-wrap gap-2">
              <CopyChip label={t("endpoint")} value="/scim/v2" />
              {SCIM_SCHEMAS.map((schema) => <CopyChip key={schema} label={t("schemas")} value={schema} />)}
            </div>
            <p className="text-xs text-muted">{t("endpointHostNote")}</p>
            <ul className="space-y-1.5 text-xs text-ink-2">
              <li className="rounded-xl bg-surface px-3.5 py-2">{t("error401")}</li>
              <li className="rounded-xl bg-surface px-3.5 py-2">{t("error403")}</li>
              <li className="rounded-xl bg-surface px-3.5 py-2">{t("error409")}</li>
            </ul>
          </div>
        ) : null}
      </div>

      {issueOpen ? (
        <IssueTokenDialog
          t={t}
          onClose={() => setIssueOpen(false)}
          onIssue={(body) => {
            setIssueOpen(false);
            setStepUp({
              action: t("issueToken"),
              run: async (grant) => {
                const res = await issueScimToken({ ...body, stepUpToken: grant });
                if (res.status === "success" && res.data) setOneTime(res.data.plaintext);
              },
            });
          }}
        />
      ) : null}

      {stepUp ? (
        <StepUpDialog
          action={stepUp.action}
          scope="org:scim"
          onClose={() => setStepUp(null)}
          onVerified={async (grant) => {
            const { run } = stepUp;
            setStepUp(null);
            await run(grant);
          }}
        />
      ) : null}
    </div>
  );
}

function TokenRow({
  t, notRecorded, token, onRotate, onRevoke,
}: {
  t: ReturnType<typeof useTranslations>;
  notRecorded: string;
  token: ScimTokenRow;
  onRotate: (overlapDays: number) => void;
  onRevoke: (reason: string, emergency: boolean) => void;
}) {
  const [revoking, setRevoking] = React.useState(false);
  const [reason, setReason] = React.useState("");
  const [rotating, setRotating] = React.useState(false);
  const [overlapDays, setOverlapDays] = React.useState(7);
  const statusCls =
    token.status === "active" ? "bg-emerald-50 text-emerald-700"
    : token.status === "revoked" ? "bg-red-50 text-error"
    : "bg-surface text-muted";
  return (
    <article className="rounded-card border border-default bg-card p-4" aria-label={token.name}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-extrabold text-ink">{token.name}</span>
        <span className={cn("rounded-chip px-2 py-0.5 text-xs font-extrabold", statusCls)}>
          {token.status === "active" ? t("statusActive") : token.status === "revoked" ? t("statusRevoked") : t("statusExpired")}
        </span>
        <span className="rounded-chip bg-surface px-2 py-0.5 text-xs font-bold text-muted">{token.scope}</span>
        {/* Identity, never the secret: prefix + fingerprint only. */}
        <span className="ml-auto font-mono text-xs text-muted">
          {token.prefix}…{token.fingerprint ? <> · {t("fingerprint")} {token.fingerprint}</> : null}
        </span>
      </div>
      <p className="mt-1 text-xs text-muted">
        {t("tokenCreated")} {token.createdAt} · {t("tokenExpiry")} {token.expiresAt ?? notRecorded} ·{" "}
        {token.lastUsedAt ? `${t("tokenLastUsed")} ${token.lastUsedAt}${token.lastSourceIp ? ` (${token.lastSourceIp})` : ""}` : t("tokenNeverUsed")}
      </p>
      {token.status === "active" ? (
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          {!rotating ? (
            <button type="button" onClick={() => setRotating(true)}
              className="rounded-sm border border-default px-3 py-1.5 text-xs font-extrabold text-ink-2 hover:bg-surface">
              {t("rotate")}
            </button>
          ) : (
            <span className="flex flex-wrap items-center gap-2">
              <label className="sr-only" htmlFor={`rotate-overlap-${token.id}`}>{t("rotateOverlap")}</label>
              <select id={`rotate-overlap-${token.id}`} value={overlapDays}
                onChange={(e) => setOverlapDays(Number(e.target.value))}
                className="rounded-sm border border-default bg-card px-3 py-1.5 text-xs font-bold text-ink">
                {[0, 7, 14, 30].map((d) => <option key={d} value={d}>{t("overlapDays", { days: d })}</option>)}
              </select>
              <button type="button" onClick={() => onRotate(overlapDays)}
                className="rounded-sm bg-action px-3 py-1.5 text-xs font-extrabold text-action-fg hover:bg-action-hover">
                {t("rotateConfirm")}
              </button>
            </span>
          )}
          {!revoking ? (
            <button type="button" onClick={() => setRevoking(true)}
              className="rounded-sm border border-default px-3 py-1.5 text-xs font-extrabold text-ink-2 hover:bg-surface">
              {t("revoke")}
            </button>
          ) : (
            <span className="flex flex-wrap items-center gap-2">
              <label className="sr-only" htmlFor={`revoke-reason-${token.id}`}>{t("revokeReason")}</label>
              <input id={`revoke-reason-${token.id}`} value={reason} onChange={(e) => setReason(e.target.value)}
                placeholder={t("revokeReason")}
                className="w-52 rounded-sm border border-default px-3 py-1.5 text-xs text-ink outline-none focus:border-primary" />
              <button type="button" disabled={reason.trim().length < 5} onClick={() => onRevoke(reason.trim(), false)}
                className="rounded-sm border border-default px-3 py-1.5 text-xs font-extrabold text-ink-2 disabled:opacity-40">
                {t("revoke")}
              </button>
              <button type="button" disabled={reason.trim().length < 5} onClick={() => onRevoke(reason.trim(), true)}
                title={t("emergencyHint")}
                className="inline-flex items-center gap-1.5 rounded-sm bg-red-600 px-3 py-1.5 text-xs font-extrabold text-white disabled:opacity-40">
                <Siren className="size-3.5" aria-hidden /> {t("emergencyRevoke")}
              </button>
            </span>
          )}
        </div>
      ) : null}
    </article>
  );
}

function IssueTokenDialog({
  t, onClose, onIssue,
}: {
  t: ReturnType<typeof useTranslations>;
  onClose: () => void;
  onIssue: (body: { name: string; scope: ScimTokenScope; expiryDays: number }) => void;
}) {
  const [name, setName] = React.useState("");
  const [scope, setScope] = React.useState<ScimTokenScope>("both");
  const [expiryDays, setExpiryDays] = React.useState(90);

  return (
    <div role="dialog" aria-modal="true" aria-label={t("issueToken")} className="fixed inset-0 z-[120] flex items-center justify-center">
      <DialogTrap onClose={onClose} />
      <div className="absolute inset-0 bg-ink/40" onClick={onClose} />
      <div className="relative m-4 w-full max-w-md rounded-card border border-default bg-card p-5 shadow-modal">
        <h2 className="text-base font-extrabold text-ink">{t("issueToken")}</h2>
        <div className="mt-3 space-y-3">
          <label className="block">
            <span className="mb-1 block text-xs font-extrabold text-ink-2">{t("tokenName")}</span>
            <input value={name} onChange={(e) => setName(e.target.value)}
              className="w-full rounded-sm border border-default px-3.5 py-2 text-sm text-ink outline-none focus:border-primary" />
          </label>
          <fieldset>
            <legend className="mb-1 text-xs font-extrabold text-ink-2">{t("tokenScope")}</legend>
            <div className="flex gap-2">
              {([["users", t("scopeUsers")], ["groups", t("scopeGroups")], ["both", t("scopeBoth")]] as const).map(([key, label]) => (
                <label key={key} className={cn("cursor-pointer rounded-sm border px-3 py-1.5 text-xs font-extrabold",
                  scope === key ? "border-primary bg-primary/10 text-primary" : "border-default text-muted")}>
                  <input type="radio" name="scim-scope" className="sr-only" checked={scope === key} onChange={() => setScope(key)} />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="block max-w-[160px]">
            <span className="mb-1 block text-xs font-extrabold text-ink-2">{t("tokenExpiry")}</span>
            <select value={expiryDays} onChange={(e) => setExpiryDays(Number(e.target.value))}
              className="w-full rounded-sm border border-default bg-card px-3 py-2 text-sm font-bold text-ink">
              {[30, 90, 180, 365].map((d) => <option key={d} value={d}>{t("expiryDays", { days: d })}</option>)}
            </select>
          </label>
          {/* No IP-allowlist field: scim_tokens has no ip_ranges column, so
              an input here would silently do nothing (an inert control).
              Restore it when the backend stores AND enforces the ranges. */}
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onClose}
            className="rounded-sm border border-default px-3.5 py-1.5 text-xs font-extrabold text-ink-2 hover:bg-surface">
            ✕
          </button>
          <button
            type="button"
            disabled={name.trim().length < 3}
            onClick={() => onIssue({ name: name.trim(), scope, expiryDays })}
            className="rounded-sm bg-action px-4 py-1.5 text-xs font-extrabold text-action-fg hover:bg-action-hover disabled:opacity-40"
          >
            {t("issueToken")}
          </button>
        </div>
      </div>
    </div>
  );
}
