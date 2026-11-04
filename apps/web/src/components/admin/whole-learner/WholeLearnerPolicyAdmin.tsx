"use client";

/**
 * District admin → Sensitive health & SEL content
 * (docs/redesign/whole-learner-district-policy.md §5–§7).
 *
 * Renders ONLY what the server resolves: the jurisdiction, its reviewed
 * policy pack, the per-topic legal floor (with citations), the active and
 * pending district versions. Rules this screen enforces:
 *   1. Nothing here claims legal compliance — the floor is "what your
 *      reviewed policy pack requires", and counsel decides.
 *   2. A choice looser than its floor can't be selected; the server still
 *      rejects one (`policy.looser_than_floor`) and the citation is shown.
 *   3. Turning content ON takes two people: the proposer can't approve their
 *      own proposal. Turning it OFF (revoke) takes one.
 *   4. The approver types their own name — never pre-filled.
 *   5. No live route ⇒ a truthful "not available yet" state: every
 *      sensitive topic stays off; never an empty or approved-looking policy.
 */
import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";
import {
  WHOLE_LEARNER_CONSENT_MODES,
  WHOLE_LEARNER_GRADE_BANDS,
  WHOLE_LEARNER_POLICY_STEP_UP_SCOPE,
  atLeastAsStrict,
  decideWholeLearnerProposal,
  getWholeLearnerPolicy,
  isWholeLearnerPolicyNotLive,
  isWholeLearnerStepUpRequired,
  listWholeLearnerPolicyHistory,
  proposeWholeLearnerPolicy,
  revokeWholeLearnerPolicy,
  type WholeLearnerConsentMode,
  type WholeLearnerCrisisProtocol,
  type WholeLearnerGradeBand,
  type WholeLearnerPolicyVersion,
  type WholeLearnerPolicyView,
  type WholeLearnerTopicChoice,
  type WholeLearnerTopicFloor,
} from "@/lib/api/whole-learner-policy";
import type { Result } from "@/lib/contracts/types";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AdminNotConfiguredPanel, AdminUnavailablePanel } from "@/components/admin/ui/AdminStatePanels";
import { AdminConfirmDialog } from "@/components/admin/ui/AdminConfirmDialog";
import { StepUpDialog } from "@/components/admin/StepUpDialog";
import { Loading } from "@/components/states/Loading";
import {
  ADMIN_FIELD_LABEL,
  ADMIN_INPUT,
  ADMIN_PANEL,
  ADMIN_PANEL_TITLE,
  ADMIN_PRIMARY_BUTTON,
  ADMIN_SECONDARY_BUTTON,
} from "@/components/admin/ui/admin-console-classes";

type Load =
  | { kind: "loading" }
  | { kind: "notLive" }
  | { kind: "error"; reference?: string }
  | { kind: "ready"; view: WholeLearnerPolicyView; history: WholeLearnerPolicyVersion[] };

const CHECKIN_TOPIC = "feelings_checkin";
const PILL = "inline-flex items-center rounded-sm border px-2 py-0.5 text-xs font-bold";

function draftFrom(view: WholeLearnerPolicyView): WholeLearnerTopicChoice[] {
  return view.floors.map((f) => {
    const current = view.active?.topics.find((c) => c.topic === f.topic);
    return current
      ? { ...current }
      : { topic: f.topic, enabled: false, gradeBands: [...f.gradeBands], consentMode: f.consentMode, noticeLeadDays: f.noticeLeadDays };
  });
}

export function WholeLearnerPolicyAdmin() {
  const t = useTranslations("admin.wholeLearner");
  const format = useFormatter();
  const [state, setState] = React.useState<Load>({ kind: "loading" });
  const [editing, setEditing] = React.useState(false);
  const [revokeOpen, setRevokeOpen] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setState({ kind: "loading" });
    const [policy, history] = await Promise.all([getWholeLearnerPolicy(), listWholeLearnerPolicyHistory()]);
    if (isWholeLearnerPolicyNotLive(policy)) return setState({ kind: "notLive" });
    if (policy.status !== "success" || !policy.data) return setState({ kind: "error", reference: policy.error?.ref });
    setState({ kind: "ready", view: policy.data, history: history.status === "success" ? history.data ?? [] : [] });
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  const date = (iso?: string | null) => (iso ? format.dateTime(new Date(iso), { dateStyle: "medium" }) : "");

  return (
    <div className="space-y-5">
      <AdminPageHeader title={t("title")} description={t("subtitle")} />
      <p className="rounded-lg border border-default bg-ws-panel px-4 py-3 text-sm text-ink-2">{t("counselNote")}</p>
      {notice ? (
        <p role="status" aria-live="polite" className="text-sm font-bold text-ink">
          {notice}
        </p>
      ) : null}
      {state.kind === "loading" ? <Loading label={t("loading")} /> : null}
      {state.kind === "notLive" ? <AdminNotConfiguredPanel title={t("notLive.title")} body={t("notLive.body")} /> : null}
      {state.kind === "error" ? (
        <AdminUnavailablePanel reason={t("errorBody")} reference={state.reference} onRetry={() => void load()} />
      ) : null}
      {state.kind === "ready" ? (
        <Ready
          view={state.view}
          history={state.history}
          date={date}
          editing={editing}
          setEditing={setEditing}
          onChanged={(msg) => {
            setNotice(msg);
            setEditing(false);
            void load();
          }}
          onRevoke={() => setRevokeOpen(true)}
        />
      ) : null}
      {revokeOpen ? (
        <AdminConfirmDialog
          title={t("revoke.title")}
          body={t("revoke.body")}
          confirmLabel={t("revoke.confirm")}
          tone="danger"
          stepUp={{ scope: WHOLE_LEARNER_POLICY_STEP_UP_SCOPE, action: t("revoke.title") }}
          onClose={() => setRevokeOpen(false)}
          onConfirm={async (token) => {
            const r = await revokeWholeLearnerPolicy(token);
            if (r.status !== "success") return { ok: false, error: t("errorBody") };
            setRevokeOpen(false);
            setNotice(t("revoke.done"));
            void load();
            return { ok: true };
          }}
        />
      ) : null}
    </div>
  );
}

function Ready({
  view,
  history,
  date,
  editing,
  setEditing,
  onChanged,
  onRevoke,
}: {
  view: WholeLearnerPolicyView;
  history: WholeLearnerPolicyVersion[];
  date: (iso?: string | null) => string;
  editing: boolean;
  setEditing: (v: boolean) => void;
  onChanged: (msg: string) => void;
  onRevoke: () => void;
}) {
  const t = useTranslations("admin.wholeLearner");
  if (!view.jurisdiction) {
    return (
      <AdminNotConfiguredPanel
        title={t("noJurisdiction.title")}
        body={t("noJurisdiction.body")}
        action={{ label: t("noJurisdiction.action"), href: "/admin/district/settings" }}
      />
    );
  }
  const packActive = view.pack?.state === "active";
  return (
    <>
      <section className={ADMIN_PANEL} aria-labelledby="wl-jurisdiction">
        <h2 id="wl-jurisdiction" className={ADMIN_PANEL_TITLE}>
          {t("jurisdiction.title")}
        </h2>
        <dl className="mt-3 grid gap-3 text-sm min-[834px]:grid-cols-3">
          <div>
            <dt className={ADMIN_FIELD_LABEL}>{t("jurisdiction.region")}</dt>
            <dd className="mt-1 font-bold text-ink">{view.jurisdiction.label}</dd>
          </div>
          <div>
            <dt className={ADMIN_FIELD_LABEL}>{t("jurisdiction.pack")}</dt>
            <dd className="mt-1 text-ink">
              {view.pack ? (
                <>
                  <span className="font-mono text-xs">{view.pack.version}</span>{" "}
                  <span className={`${PILL} ${packActive ? "border-action text-action" : "border-default text-ink-2"}`}>
                    {packActive ? t("jurisdiction.packActive") : t("jurisdiction.packNotActive")}
                  </span>
                </>
              ) : (
                t("jurisdiction.noPack")
              )}
            </dd>
          </div>
          <div>
            <dt className={ADMIN_FIELD_LABEL}>{t("jurisdiction.reviewed")}</dt>
            <dd className="mt-1 text-ink">
              {view.pack?.reviewedBy ? t("jurisdiction.reviewedBy", { name: view.pack.reviewedBy, date: date(view.pack.reviewedAt) }) : t("jurisdiction.notReviewed")}
            </dd>
          </div>
        </dl>
      </section>

      {!packActive ? (
        <AdminNotConfiguredPanel title={t("packPending.title")} body={t("packPending.body", { region: view.jurisdiction.label })} />
      ) : (
        <>
          <StatusPanel view={view} date={date} onChanged={onChanged} onRevoke={onRevoke} />
          {editing ? (
            <ProposalForm view={view} onCancel={() => setEditing(false)} onSubmitted={() => onChanged(t("proposal.submitted"))} />
          ) : (
            <TopicTable view={view} onEdit={view.pending ? undefined : () => setEditing(true)} />
          )}
          <HistoryPanel history={history} date={date} />
        </>
      )}
    </>
  );
}

function StatusPanel({
  view,
  date,
  onChanged,
  onRevoke,
}: {
  view: WholeLearnerPolicyView;
  date: (iso?: string | null) => string;
  onChanged: (msg: string) => void;
  onRevoke: () => void;
}) {
  const t = useTranslations("admin.wholeLearner");
  const [approverName, setApproverName] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [stepUp, setStepUp] = React.useState<null | "approve" | "reject">(null);
  const pending = view.pending;
  const ownProposal = pending?.proposedBy.id === view.viewerId;

  const decide = async (decision: "approve" | "reject", token: string | null) => {
    if (!pending) return;
    setBusy(true);
    setError(null);
    const r = await decideWholeLearnerProposal(pending.id, decision, approverName.trim(), token);
    setBusy(false);
    if (isWholeLearnerStepUpRequired(r)) return setStepUp(decision);
    if (r.status !== "success") return setError(serverErrorText(t, r));
    onChanged(decision === "approve" ? t("approval.approved") : t("approval.rejected"));
  };

  return (
    <section className={ADMIN_PANEL} aria-labelledby="wl-status">
      <h2 id="wl-status" className={ADMIN_PANEL_TITLE}>
        {t("status.title")}
      </h2>
      <p className="mt-2 text-sm text-ink-2">
        {view.active
          ? t("status.active", { version: view.active.version, date: date(view.active.effectiveFrom ?? view.active.decidedAt), name: view.active.decidedBy?.name ?? "" })
          : t("status.none")}
      </p>
      {view.active ? (
        <button type="button" onClick={onRevoke} className={`${ADMIN_SECONDARY_BUTTON} mt-3 border-red-200 text-red-700`}>
          {t("revoke.open")}
        </button>
      ) : null}
      {pending ? (
        <div className="mt-4 rounded-lg border border-default bg-ws-panel p-4" data-testid="wl-pending">
          <p className="text-sm font-bold text-ink">
            {t("approval.pending", { version: pending.version, name: pending.proposedBy.name, date: date(pending.proposedAt) })}
          </p>
          {ownProposal ? (
            <p className="mt-1 text-sm text-ink-2">{t("approval.ownProposal")}</p>
          ) : (
            <div className="mt-3 space-y-3">
              <p className="text-sm text-ink-2">{t("approval.twoPerson")}</p>
              <label className="block max-w-sm">
                <span className={ADMIN_FIELD_LABEL}>{t("approval.nameLabel")}</span>
                <input
                  className={`${ADMIN_INPUT} mt-1 w-full`}
                  value={approverName}
                  onChange={(e) => setApproverName(e.currentTarget.value)}
                  autoComplete="off"
                />
              </label>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy || approverName.trim().length < 2}
                  onClick={() => void decide("approve", null)}
                  className={ADMIN_PRIMARY_BUTTON}
                >
                  {t("approval.approve")}
                </button>
                <button type="button" disabled={busy} onClick={() => void decide("reject", null)} className={ADMIN_SECONDARY_BUTTON}>
                  {t("approval.reject")}
                </button>
              </div>
            </div>
          )}
          {error ? (
            <p role="alert" className="mt-2 text-sm font-bold text-red-700">
              {error}
            </p>
          ) : null}
        </div>
      ) : null}
      {stepUp ? (
        <StepUpDialog
          action={stepUp === "approve" ? t("approval.approve") : t("approval.reject")}
          scope={WHOLE_LEARNER_POLICY_STEP_UP_SCOPE}
          onClose={() => setStepUp(null)}
          onVerified={(token) => {
            const d = stepUp;
            setStepUp(null);
            void decide(d, token);
          }}
        />
      ) : null}
    </section>
  );
}

function serverErrorText(t: ReturnType<typeof useTranslations>, r: Result<unknown>): string {
  const code = r.status === "error" ? r.error?.code : undefined;
  const known = ["policy.looser_than_floor", "policy.same_approver", "policy.crisis_protocol_required", "policy.dpia_required", "policy.version_conflict"];
  return code && known.includes(code) ? t(`errors.${code.replace("policy.", "")}`) : t("errorBody");
}

function floorSummary(t: ReturnType<typeof useTranslations>, f: WholeLearnerTopicFloor): string {
  if (!f.allowed) return t("floor.notAllowed");
  return t("floor.summary", {
    mode: t(`consentMode.${f.consentMode}`),
    grades: f.gradeBands.map((g) => t(`gradeBand.${g}`)).join(", "),
    days: f.noticeLeadDays,
  });
}

function TopicTable({ view, onEdit }: { view: WholeLearnerPolicyView; onEdit?: () => void }) {
  const t = useTranslations("admin.wholeLearner");
  return (
    <section className={ADMIN_PANEL} aria-labelledby="wl-topics">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="wl-topics" className={ADMIN_PANEL_TITLE}>
          {t("topics.title")}
        </h2>
        {onEdit ? (
          <button type="button" onClick={onEdit} className={ADMIN_PRIMARY_BUTTON}>
            {t("proposal.open")}
          </button>
        ) : null}
      </div>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead>
            <tr className="border-b border-default text-xs text-ink-2">
              <th scope="col" className="py-2 pr-3 font-bold">{t("topics.topic")}</th>
              <th scope="col" className="py-2 pr-3 font-bold">{t("topics.floor")}</th>
              <th scope="col" className="py-2 font-bold">{t("topics.district")}</th>
            </tr>
          </thead>
          <tbody>
            {view.floors.map((f) => {
              const c = view.active?.topics.find((x) => x.topic === f.topic);
              return (
                <tr key={f.topic} className="border-b border-default align-top last:border-0">
                  <th scope="row" className="py-3 pr-3 font-bold text-ink">{t(`topic.${f.topic}`)}</th>
                  <td className="py-3 pr-3 text-ink-2">
                    <p>{floorSummary(t, f)}</p>
                    <ul className="mt-1 space-y-0.5 text-xs">
                      {f.citations.map((ci) => (
                        <li key={ci.citation}>
                          {ci.url ? (
                            <a href={ci.url} className="underline underline-offset-2" target="_blank" rel="noreferrer">
                              {ci.authority} · {ci.citation}
                            </a>
                          ) : (
                            `${ci.authority} · ${ci.citation}`
                          )}
                        </li>
                      ))}
                    </ul>
                  </td>
                  <td className="py-3 text-ink">
                    {c?.enabled
                      ? t("topics.on", {
                          mode: t(`consentMode.${c.consentMode}`),
                          grades: c.gradeBands.map((g) => t(`gradeBand.${g}`)).join(", "),
                        })
                      : t("topics.off")}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function ProposalForm({ view, onCancel, onSubmitted }: { view: WholeLearnerPolicyView; onCancel: () => void; onSubmitted: () => void }) {
  const t = useTranslations("admin.wholeLearner");
  const [topics, setTopics] = React.useState<WholeLearnerTopicChoice[]>(() => draftFrom(view));
  const [crisis, setCrisis] = React.useState<WholeLearnerCrisisProtocol>(
    () => view.active?.crisisProtocol ?? { responderRole: "", hours: "", afterHoursFallback: "" },
  );
  const [boardPolicyRef, setBoardPolicyRef] = React.useState(view.active?.boardPolicyRef ?? "");
  const [titleIvFunded, setTitleIvFunded] = React.useState(false);
  const [dpiaOnFile, setDpiaOnFile] = React.useState(false);
  const [attested, setAttested] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [stepUpOpen, setStepUpOpen] = React.useState(false);

  const floorOf = (topic: string) => view.floors.find((f) => f.topic === topic)!;
  const update = (i: number, patch: Partial<WholeLearnerTopicChoice>) =>
    setTopics((prev) => prev.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  const needsCrisis = topics.some((c) => c.enabled && (c.topic === CHECKIN_TOPIC || floorOf(c.topic).crisisProtocolRequired));
  const crisisComplete = !needsCrisis || (crisis.responderRole.trim() && crisis.hours.trim() && crisis.afterHoursFallback.trim());
  const canSubmit = attested && boardPolicyRef.trim().length > 0 && crisisComplete && !busy;

  const submit = async (token: string | null) => {
    setBusy(true);
    setError(null);
    const chosen = topics.map((c) => (titleIvFunded && c.topic === CHECKIN_TOPIC && !atLeastAsStrict(c.consentMode, "parent_opt_in_written") ? { ...c, consentMode: "parent_opt_in_written" as const } : c));
    const r = await proposeWholeLearnerPolicy(
      { topics: chosen, crisisProtocol: needsCrisis ? crisis : null, boardPolicyRef: boardPolicyRef.trim(), titleIvFunded, dpiaOnFile, attestation: true },
      token,
    );
    setBusy(false);
    if (isWholeLearnerStepUpRequired(r)) return setStepUpOpen(true);
    if (r.status !== "success") return setError(serverErrorText(t, r));
    onSubmitted();
  };

  return (
    <section className={ADMIN_PANEL} aria-labelledby="wl-proposal">
      <h2 id="wl-proposal" className={ADMIN_PANEL_TITLE}>
        {t("proposal.title")}
      </h2>
      <p className="mt-1 text-sm text-ink-2">{t("proposal.help")}</p>
      <div className="mt-4 space-y-4">
        {topics.map((c, i) => {
          const f = floorOf(c.topic);
          const modes = WHOLE_LEARNER_CONSENT_MODES.filter((m) => m !== "not_permitted" && atLeastAsStrict(m, f.consentMode));
          const offerable = f.allowed && modes.length > 0;
          const id = `wl-topic-${c.topic}`;
          return (
            <fieldset key={c.topic} className="rounded-lg border border-default p-3" aria-describedby={`${id}-floor`}>
              <legend className="px-1 text-sm font-bold text-ink">{t(`topic.${c.topic}`)}</legend>
              <p id={`${id}-floor`} className="text-xs text-ink-2">
                {t("floor.label")}: {floorSummary(t, f)}
              </p>
              <label className="mt-2 flex min-h-[44px] items-center gap-2 text-sm text-ink">
                <input
                  type="checkbox"
                  checked={c.enabled}
                  disabled={!offerable}
                  onChange={(e) => update(i, { enabled: e.currentTarget.checked })}
                  className="size-4 accent-action"
                />
                {t("proposal.offer")}
              </label>
              {c.enabled ? (
                <div className="mt-2 grid gap-3 min-[834px]:grid-cols-3">
                  <label className="block">
                    <span className={ADMIN_FIELD_LABEL}>{t("proposal.consentMode")}</span>
                    <select
                      className={`${ADMIN_INPUT} mt-1 w-full`}
                      value={c.consentMode}
                      onChange={(e) => update(i, { consentMode: e.currentTarget.value as WholeLearnerConsentMode })}
                    >
                      {modes.map((m) => (
                        <option key={m} value={m}>
                          {t(`consentMode.${m}`)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <fieldset>
                    <legend className={ADMIN_FIELD_LABEL}>{t("proposal.grades")}</legend>
                    <div className="mt-1 flex flex-wrap gap-x-3">
                      {WHOLE_LEARNER_GRADE_BANDS.filter((g) => f.gradeBands.includes(g)).map((g: WholeLearnerGradeBand) => (
                        <label key={g} className="flex min-h-[44px] items-center gap-1.5 text-sm text-ink">
                          <input
                            type="checkbox"
                            checked={c.gradeBands.includes(g)}
                            onChange={(e) =>
                              update(i, { gradeBands: e.currentTarget.checked ? [...c.gradeBands, g] : c.gradeBands.filter((x) => x !== g) })
                            }
                            className="size-4 accent-action"
                          />
                          {t(`gradeBand.${g}`)}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <label className="block">
                    <span className={ADMIN_FIELD_LABEL}>{t("proposal.noticeDays")}</span>
                    <input
                      type="number"
                      min={f.noticeLeadDays}
                      className={`${ADMIN_INPUT} mt-1 w-full`}
                      value={c.noticeLeadDays}
                      onChange={(e) => update(i, { noticeLeadDays: Math.max(f.noticeLeadDays, Number(e.currentTarget.value) || 0) })}
                    />
                  </label>
                </div>
              ) : null}
            </fieldset>
          );
        })}

        {needsCrisis ? (
          <fieldset className="rounded-lg border border-default p-3">
            <legend className="px-1 text-sm font-bold text-ink">{t("crisis.title")}</legend>
            <p className="text-xs text-ink-2">{t("crisis.help")}</p>
            <div className="mt-2 grid gap-3 min-[834px]:grid-cols-3">
              {(["responderRole", "hours", "afterHoursFallback"] as const).map((k) => (
                <label key={k} className="block">
                  <span className={ADMIN_FIELD_LABEL}>{t(`crisis.${k}`)}</span>
                  <input
                    className={`${ADMIN_INPUT} mt-1 w-full`}
                    value={crisis[k]}
                    onChange={(e) => {
                      const v = e.currentTarget.value;
                      setCrisis((p) => ({ ...p, [k]: v }));
                    }}
                  />
                </label>
              ))}
            </div>
          </fieldset>
        ) : null}

        <label className="block max-w-md">
          <span className={ADMIN_FIELD_LABEL}>{t("proposal.boardPolicy")}</span>
          <input className={`${ADMIN_INPUT} mt-1 w-full`} value={boardPolicyRef} onChange={(e) => setBoardPolicyRef(e.currentTarget.value)} />
        </label>
        <label className="flex min-h-[44px] items-center gap-2 text-sm text-ink">
          <input type="checkbox" checked={titleIvFunded} onChange={(e) => setTitleIvFunded(e.currentTarget.checked)} className="size-4 accent-action" />
          {t("proposal.titleIv")}
        </label>
        <label className="flex min-h-[44px] items-center gap-2 text-sm text-ink">
          <input type="checkbox" checked={dpiaOnFile} onChange={(e) => setDpiaOnFile(e.currentTarget.checked)} className="size-4 accent-action" />
          {t("proposal.dpia")}
        </label>
        <label className="flex min-h-[44px] items-start gap-2 text-sm text-ink">
          <input type="checkbox" checked={attested} onChange={(e) => setAttested(e.currentTarget.checked)} className="mt-1 size-4 accent-action" />
          {t("proposal.attest")}
        </label>
        <p className="text-sm text-ink-2">{t("proposal.secondApprover")}</p>
        {error ? (
          <p role="alert" className="text-sm font-bold text-red-700">
            {error}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={!canSubmit} onClick={() => void submit(null)} className={ADMIN_PRIMARY_BUTTON}>
            {t("proposal.submit")}
          </button>
          <button type="button" onClick={onCancel} className={ADMIN_SECONDARY_BUTTON}>
            {t("proposal.cancel")}
          </button>
        </div>
      </div>
      {stepUpOpen ? (
        <StepUpDialog
          action={t("proposal.submit")}
          scope={WHOLE_LEARNER_POLICY_STEP_UP_SCOPE}
          onClose={() => setStepUpOpen(false)}
          onVerified={(token) => {
            setStepUpOpen(false);
            void submit(token);
          }}
        />
      ) : null}
    </section>
  );
}

function HistoryPanel({ history, date }: { history: WholeLearnerPolicyVersion[]; date: (iso?: string | null) => string }) {
  const t = useTranslations("admin.wholeLearner");
  return (
    <section className={ADMIN_PANEL} aria-labelledby="wl-history">
      <h2 id="wl-history" className={ADMIN_PANEL_TITLE}>
        {t("history.title")}
      </h2>
      {history.length === 0 ? (
        <p className="mt-2 text-sm text-ink-2">{t("history.empty")}</p>
      ) : (
        <ol className="mt-2 divide-y divide-default text-sm">
          {history.map((v) => (
            <li key={v.id} className="py-2 text-ink">
              <span className="font-bold">{t("history.version", { version: v.version })}</span> · {t(`versionState.${v.state}`)} ·{" "}
              {t("history.by", { proposer: v.proposedBy.name, date: date(v.proposedAt) })}
              {v.decidedBy ? ` · ${t("history.decided", { name: v.decidedBy.name, date: date(v.decidedAt) })}` : ""}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
