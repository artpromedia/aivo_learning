"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { BadgeCheck, CircleAlert, KeyRound, RefreshCcw, Siren, XCircle } from "lucide-react";
import {
  getOrgScim, issueScimToken, listScimActivity, resolveScimGroup, retryScimActivity,
  revokeScimToken, rotateScimToken,
  type OrgScimState, type ScimActivityRow, type ScimTokenRow,
} from "@/lib/api/admin-scim";
import { StepUpDialog } from "@/components/admin/StepUpDialog";
import { OneTimeSecretDisplay, CopyChip } from "@/components/admin/SecurityFields";
import { ErrorState } from "@/components/states/ErrorState";
import { Loading } from "@/components/states/Loading";
import { EmptyState } from "@/components/states/EmptyState";
import { cn } from "@/lib/cn";

/**
 * ★SCIM console (admin design doc 09; packet A8; journey DA-05; board 1f).
 *
 * Tokens · Activity · Groups · Diagnostics · History. The design's
 * non-negotiable is PLAINTEXT ONCE: a token's value exists in exactly one
 * response — the issue/rotate call — and is shown through
 * OneTimeSecretDisplay (blur-until-reveal, copy-confirm before continue).
 * Every list view carries prefix + fingerprint only; the acceptance map's
 * DA-05 API test asserts the GET never returns plaintext. Issue, rotate and
 * revoke all take a fresh `org:scim` step-up; emergency revoke is immediate,
 * loud, and notifies org admins.
 */
export default function DistrictScimPage() {
  const t = useTranslations("admin.scim");
  const [state, setState] = React.useState<OrgScimState | null>(null);
  const [unavailable, setUnavailable] = React.useState(false);
  const [tab, setTab] = React.useState<"tokens" | "activity" | "groups" | "diagnostics" | "history">("tokens");
  const [activity, setActivity] = React.useState<ScimActivityRow[] | null>(null);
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
    if (tab !== "activity" || activity !== null) return;
    void listScimActivity().then((res) => {
      setActivity(res.status === "success" ? res.data ?? [] : []);
    });
  }, [tab, activity]);

  if (unavailable) {
    return (
      <div>
        <h1 className="font-heading text-[28px] font-bold text-ink">{t("title")}</h1>
        <div className="mt-6 max-w-xl"><ErrorState body={t("notConfigured")} onRetry={() => void load()} /></div>
      </div>
    );
  }
  if (!state) return <Loading label={t("title")} />;

  const tabs = [
    ["tokens", t("tabTokens")], ["activity", t("tabActivity")], ["groups", t("tabGroups")],
    ["diagnostics", t("tabDiagnostics")], ["history", t("tabHistory")],
  ] as const;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-heading text-[28px] font-bold text-ink">{t("title")}</h1>
        <span className="rounded-pill bg-surface px-3 py-1 text-[12px] font-bold text-muted">
          {state.lastSyncAt ? t("lastSync", { when: state.lastSyncAt }) : t("neverSynced")}
        </span>
      </div>
      <p className="mt-0.5 text-sm text-muted">{t("subtitle")}</p>

      <div role="tablist" className="mt-5 flex flex-wrap gap-1 border-b border-default">
        {tabs.map(([key, label]) => (
          <button key={key} role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
            className={cn("-mb-px border-b-2 px-3 py-2 text-[13px] font-extrabold",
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
              className="inline-flex items-center gap-2 rounded-pill bg-primary px-4 py-2 text-[13px] font-extrabold text-white hover:bg-primary-dark">
              <KeyRound className="size-4" aria-hidden /> {t("issueToken")}
            </button>

            {state.tokens.length === 0 ? (
              <EmptyState variant="compact" title={t("noTokens")} />
            ) : (
              <ul className="space-y-2">
                {state.tokens.map((token) => (
                  <li key={token.id}>
                    <TokenRow
                      t={t}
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
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : null}

        {tab === "activity" ? (
          activity === null ? (
            <Loading label={t("tabActivity")} />
          ) : activity.length === 0 ? (
            <EmptyState variant="compact" title={t("activityEmpty")} />
          ) : (
            <div className="space-y-2">
              {activity.some((row) => row.outcome === "failed") ? (
                <button type="button"
                  onClick={() => {
                    const failed = activity.filter((row) => row.outcome === "failed").map((row) => row.id);
                    void retryScimActivity(failed).then(() => setActivity(null));
                  }}
                  className="inline-flex items-center gap-1.5 rounded-pill border border-default px-3 py-1.5 text-[12.5px] font-extrabold text-ink-2 hover:bg-surface">
                  <RefreshCcw className="size-3.5" aria-hidden /> {t("retryAll")}
                </button>
              ) : null}
              <ul className="space-y-1">
                {activity.map((row) => (
                  <li key={row.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-default bg-card px-3.5 py-2 text-[12.5px]">
                    {row.outcome === "ok" ? <BadgeCheck className="size-3.5 shrink-0 text-emerald-600" aria-hidden />
                      : row.outcome === "failed" ? <CircleAlert className="size-3.5 shrink-0 text-error" aria-hidden />
                      : <XCircle className="size-3.5 shrink-0 text-muted" aria-hidden />}
                    <span className="font-bold text-ink-2">{row.kind}</span>
                    <span className="font-mono text-ink-2">{row.subject}</span>
                    <span className="text-muted">{row.at}</span>
                    {row.errorClass ? <span className="font-mono text-[11px] font-bold text-error">{row.errorClass}</span> : null}
                    {row.skippedWhy ? <span className="text-[11.5px] text-muted">{row.skippedWhy}</span> : null}
                    {row.outcome === "failed" ? (
                      <button type="button" onClick={() => void retryScimActivity([row.id]).then(() => setActivity(null))}
                        className="ml-auto rounded-pill border border-default px-2.5 py-0.5 text-[11.5px] font-extrabold text-ink-2 hover:bg-surface">
                        {t("retry")}
                      </button>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          )
        ) : null}

        {tab === "groups" ? (
          state.unmappedGroups.length === 0 ? (
            <EmptyState variant="compact" title={t("groupsEmpty")} />
          ) : (
            <ul className="space-y-2">
              {state.unmappedGroups.map((group) => (
                <li key={group.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-default bg-card px-3.5 py-2.5 text-[13px]">
                  <span className="font-bold text-ink">{group.name}</span>
                  <span className="text-[12px] text-muted">{t("affected", { count: group.memberCount })}</span>
                  <span className="ml-auto flex gap-2">
                    <button type="button"
                      onClick={() => void resolveScimGroup(group.id, { action: "map", role: "teacher" }).then(() => void load())}
                      className="rounded-pill bg-primary px-3 py-1 text-[12px] font-extrabold text-white hover:bg-primary-dark">
                      {t("resolve")}
                    </button>
                    <button type="button"
                      onClick={() => void resolveScimGroup(group.id, { action: "ignore" }).then(() => void load())}
                      className="rounded-pill border border-default px-3 py-1 text-[12px] font-extrabold text-ink-2 hover:bg-surface">
                      {t("ignore")}
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )
        ) : null}

        {tab === "diagnostics" ? (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <CopyChip label={t("endpoint")} value={state.endpointUrl} />
              {state.schemas.map((schema) => <CopyChip key={schema} label={t("schemas")} value={schema} />)}
            </div>
            <ul className="space-y-1.5 text-[12.5px] text-ink-2">
              <li className="rounded-xl bg-surface px-3.5 py-2">{t("error401")}</li>
              <li className="rounded-xl bg-surface px-3.5 py-2">{t("error403")}</li>
              <li className="rounded-xl bg-surface px-3.5 py-2">{t("error409")}</li>
            </ul>
          </div>
        ) : null}

        {tab === "history" ? (
          state.history.length === 0 ? (
            <p className="text-[13px] text-muted">{t("historyEmpty")}</p>
          ) : (
            <ul className="space-y-1.5">
              {state.history.map((entry, i) => (
                <li key={i} className="rounded-xl border border-default bg-card px-3.5 py-2 text-[12.5px] text-ink-2">
                  <b>{entry.action}</b> · {entry.actor} · {entry.at}
                </li>
              ))}
            </ul>
          )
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
  t, token, onRotate, onRevoke,
}: {
  t: ReturnType<typeof useTranslations>;
  token: ScimTokenRow;
  onRotate: (overlapDays: number) => void;
  onRevoke: (reason: string, emergency: boolean) => void;
}) {
  const [revoking, setRevoking] = React.useState(false);
  const [reason, setReason] = React.useState("");
  const statusCls =
    token.status === "active" ? "bg-emerald-50 text-emerald-700"
    : token.status === "revoked" ? "bg-red-50 text-error"
    : "bg-surface text-muted";
  return (
    <article className="rounded-card border border-default bg-card p-4" aria-label={token.name}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[13.5px] font-extrabold text-ink">{token.name}</span>
        <span className={cn("rounded-pill px-2 py-0.5 text-[11px] font-extrabold", statusCls)}>
          {token.status === "active" ? t("statusActive") : token.status === "revoked" ? t("statusRevoked") : t("statusExpired")}
        </span>
        <span className="rounded-pill bg-surface px-2 py-0.5 text-[11px] font-bold text-muted">{token.scope}</span>
        {/* Identity, never the secret: prefix + fingerprint only. */}
        <span className="ml-auto font-mono text-[11px] text-muted">{token.prefix}… · {t("fingerprint")} {token.fingerprint}</span>
      </div>
      <p className="mt-1 text-[12px] text-muted">
        {t("tokenCreated")} {token.createdAt} · {t("tokenExpiry")} {token.expiresAt} ·{" "}
        {token.lastUsedAt ? `${t("tokenLastUsed")} ${token.lastUsedAt}${token.lastSourceIp ? ` (${token.lastSourceIp})` : ""}` : t("tokenNeverUsed")}
      </p>
      {token.status === "active" ? (
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => onRotate(7)}
            className="rounded-pill border border-default px-3 py-1.5 text-[12.5px] font-extrabold text-ink-2 hover:bg-surface">
            {t("rotate")}
          </button>
          {!revoking ? (
            <button type="button" onClick={() => setRevoking(true)}
              className="rounded-pill border border-default px-3 py-1.5 text-[12.5px] font-extrabold text-ink-2 hover:bg-surface">
              {t("revoke")}
            </button>
          ) : (
            <span className="flex flex-wrap items-center gap-2">
              <label className="sr-only" htmlFor={`revoke-reason-${token.id}`}>{t("revokeReason")}</label>
              <input id={`revoke-reason-${token.id}`} value={reason} onChange={(e) => setReason(e.target.value)}
                placeholder={t("revokeReason")}
                className="w-52 rounded-xl border border-default px-3 py-1.5 text-[12.5px] text-ink outline-none focus:border-primary" />
              <button type="button" disabled={reason.trim().length < 5} onClick={() => onRevoke(reason.trim(), false)}
                className="rounded-pill border border-default px-3 py-1.5 text-[12.5px] font-extrabold text-ink-2 disabled:opacity-40">
                {t("revoke")}
              </button>
              <button type="button" disabled={reason.trim().length < 5} onClick={() => onRevoke(reason.trim(), true)}
                title={t("emergencyHint")}
                className="inline-flex items-center gap-1.5 rounded-pill bg-red-600 px-3 py-1.5 text-[12.5px] font-extrabold text-white disabled:opacity-40">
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
  onIssue: (body: { name: string; scope: "users" | "groups" | "both"; expiryDays: number; ipRanges: string[] }) => void;
}) {
  const [name, setName] = React.useState("");
  const [scope, setScope] = React.useState<"users" | "groups" | "both">("both");
  const [expiryDays, setExpiryDays] = React.useState(90);
  const [ipRanges, setIpRanges] = React.useState("");

  return (
    <div role="dialog" aria-modal="true" aria-label={t("issueToken")} className="fixed inset-0 z-[120] flex items-center justify-center">
      <div className="absolute inset-0 bg-ink/40" onClick={onClose} />
      <div className="relative m-4 w-full max-w-md rounded-card border border-default bg-card p-5 shadow-modal">
        <h2 className="text-[15px] font-extrabold text-ink">{t("issueToken")}</h2>
        <div className="mt-3 space-y-3">
          <label className="block">
            <span className="mb-1 block text-[12.5px] font-extrabold text-ink-2">{t("tokenName")}</span>
            <input value={name} onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-default px-3.5 py-2 text-[13px] text-ink outline-none focus:border-primary" />
          </label>
          <fieldset>
            <legend className="mb-1 text-[12.5px] font-extrabold text-ink-2">{t("tokenScope")}</legend>
            <div className="flex gap-2">
              {([["users", t("scopeUsers")], ["groups", t("scopeGroups")], ["both", t("scopeBoth")]] as const).map(([key, label]) => (
                <label key={key} className={cn("cursor-pointer rounded-pill border px-3 py-1.5 text-[12.5px] font-extrabold",
                  scope === key ? "border-primary bg-primary/10 text-primary" : "border-default text-muted")}>
                  <input type="radio" name="scim-scope" className="sr-only" checked={scope === key} onChange={() => setScope(key)} />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="block max-w-[160px]">
            <span className="mb-1 block text-[12.5px] font-extrabold text-ink-2">{t("tokenExpiry")}</span>
            <select value={expiryDays} onChange={(e) => setExpiryDays(Number(e.target.value))}
              className="w-full rounded-xl border border-default bg-card px-3 py-2 text-[13px] font-bold text-ink">
              {[30, 90, 180, 365].map((d) => <option key={d} value={d}>{t("expiryDays", { days: d })}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-[12.5px] font-extrabold text-ink-2">{t("tokenIpRanges")}</span>
            <input value={ipRanges} onChange={(e) => setIpRanges(e.target.value)} placeholder="10.0.0.0/8, 192.168.1.0/24"
              className="w-full rounded-xl border border-default px-3.5 py-2 font-mono text-[12.5px] text-ink outline-none focus:border-primary" />
          </label>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onClose}
            className="rounded-pill border border-default px-3.5 py-1.5 text-[12.5px] font-extrabold text-ink-2 hover:bg-surface">
            ✕
          </button>
          <button
            type="button"
            disabled={name.trim().length < 3}
            onClick={() => onIssue({
              name: name.trim(),
              scope,
              expiryDays,
              ipRanges: ipRanges.split(",").map((s) => s.trim()).filter(Boolean),
            })}
            className="rounded-pill bg-primary px-4 py-1.5 text-[12.5px] font-extrabold text-white hover:bg-primary-dark disabled:opacity-40"
          >
            {t("issueToken")}
          </button>
        </div>
      </div>
    </div>
  );
}
