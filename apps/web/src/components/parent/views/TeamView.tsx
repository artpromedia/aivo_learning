"use client";

/**
 * Parent → Team & access screen.
 *
 * Surfaces the parent's full control over caregiver and parent-invited
 * therapist relationships:
 *   - Invite (with preset selection + customization)
 *   - Resend / Cancel pending invitations
 *   - View active grants
 *   - Edit per-permission grants
 *   - Pause / restore / revoke
 *   - See pending invitations and recent status history
 *
 * The screen is permission-aware end to end: every action calls the
 * `family-svc` access-grants API, which enforces "only the granting
 * parent may change permissions / status". The frontend disables actions
 * the parent shouldn't see (e.g. the resend button on an accepted grant).
 *
 * GL-F13 (design pack D01 §03): the three status mutations gave the parent
 * nothing back. Each was
 *
 *     onClick={async () => { await suspendGrant(grant.id); await reload(); }}
 *
 * with no pending state, no error handling, and — for revoke — an English
 * `window.confirm("End this access? …")` that neither localized nor named
 * who was losing what. Because the wire helpers THROW on a non-OK response,
 * a refused or failed revoke became an unhandled rejection: the row
 * re-rendered unchanged and the parent was told nothing at all. On a control
 * that governs who can see a child's therapy notes, "nothing happened" and
 * "it failed" must not look identical.
 *
 * Every action now runs through `runGrantAction` below: one effect per click
 * (an in-flight guard, and the button disabled while pending), a visible
 * pending state, success only once the server confirms AND the reload lands,
 * a visible retryable error otherwise, and focus returned to the row.
 * Revoke's confirmation is the localized ConfirmDialog, naming the person,
 * the learner and the exact scope being withdrawn.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { ConfirmDialog } from "@/components/states/ConfirmDialog";
import {
  CheckCircle2,
  Clock,
  PauseCircle,
  ShieldCheck,
  ShieldOff,
  UserPlus,
  X,
} from "lucide-react";
import {
  listGrantsForLearner,
  listInvitationsForLearner,
  inviteCaregiver,
  inviteTherapist,
  cancelInvitation,
  resendInvitation,
  updateGrantPermissions,
  suspendGrant,
  restoreGrant,
  revokeGrant,
  getCatalogue,
  type PermissionCatalogueDef,
  type PermissionPresetRow,
  type InviteEmailDelivery,
} from "@/lib/api/wire/access";
import type {
  AccessGrantSummary,
  AccessInvitationSummary,
  RelationshipKind,
} from "@/lib/contracts/learner-permissions";
import { displayName } from "@aivo/identity-display";
import Link from "next/link";
import * as api from "@/lib/api";
import type { BaselineReadiness } from "@/lib/api";
import { entryForMember } from "@/lib/readiness/model";
import { RequirementChip } from "@/components/parent/readiness/RequirementChip";
import { EvidenceStateBadge } from "@/components/parent/readiness/EvidenceStateBadge";
import { Loading } from "@/components/states/Loading";
import { EmptyState } from "@/components/states/EmptyState";
import { ErrorState } from "@/components/states/ErrorState";
import { useParentLearners } from "../ParentLearnerContext";

type Tab = "caregivers" | "therapists" | "invitations" | "activity";

/**
 * Canonical baseline readiness for the active learner (ADR 0014). Hub B
 * renders the SAME RequirementChip / canonical evidence state as the per-
 * learner Care-Team hub — read-only here, with a link to the Readiness
 * Center — so the two hubs can never disagree. Null while unavailable
 * (nothing rendered; never an invented state).
 */
/** The three status mutations a parent can run on a grant. */
type GrantAction = "suspend" | "restore" | "revoke";

/**
 * The learner's display name, so a confirmation can say whose team the
 * person is being removed from. Published by the screen, which already
 * resolves it for the subtitle.
 */
const LearnerNameContext = React.createContext<string>("");

/**
 * A readable summary of what the person can currently see, for the
 * confirmation body. D01 §03 spells out the scope in the dialog — "Dana will
 * immediately lose access to Maya's sessions, speech goals and notes" — so
 * the parent knows exactly what they are withdrawing.
 *
 * Built from the grant's OWN permission keys. The catalogue carries no
 * display label for a permission — the edit list below renders the raw key
 * for the same reason — so the keys are humanized here rather than mapped
 * through an invented label table. A key is never DROPPED from the summary:
 * understating the scope of a revocation would be worse than showing a
 * technical-looking name.
 */
function scopeSummary(
  grant: AccessGrantSummary,
  t: (key: string, values?: Record<string, string | number>) => string,
): string {
  const named = grant.permissions.map((key) => key.replace(/[_.]/g, " "));
  if (named.length === 0) return t("revokeConfirm.scopeUnknown");
  if (named.length <= 3) return named.join(", ");
  return t("revokeConfirm.scopeMore", {
    first: named.slice(0, 3).join(", "),
    more: named.length - 3,
  });
}

const ReadinessContext = React.createContext<{ readiness: BaselineReadiness | null; learnerId: string | null }>({
  readiness: null,
  learnerId: null,
});

/**
 * Grant rows carry a `userId`; the care-team read carries names and emails for
 * the same people. Joining them is what turns "User a1b2c3d4…" — which is what
 * these rows used to render — into "David Reyes". A member the team read does
 * not cover stays unnamed in words, never as an id fragment.
 */
const MemberNamesContext = React.createContext<(userId: string) => { name: string | null; email: string | null }>(
  () => ({ name: null, email: null }),
);

function useMemberNames(learnerId: string | undefined) {
  const [members, setMembers] = React.useState<Record<string, { name: string | null; email: string | null }>>({});

  React.useEffect(() => {
    if (!learnerId) return;
    let cancelled = false;
    void api.listTeamMembers(learnerId).then((res) => {
      if (cancelled || res.status !== "success") return;
      const next: Record<string, { name: string | null; email: string | null }> = {};
      for (const m of res.data ?? []) next[m.id] = { name: displayName(m.name), email: displayName(m.email) };
      setMembers(next);
    });
    return () => {
      cancelled = true;
    };
  }, [learnerId]);

  return React.useCallback(
    (userId: string) => members[userId] ?? { name: null, email: null },
    [members],
  );
}

export function TeamView() {
  const t = useTranslations("parent.team");
  const tc = useTranslations("common");
  const { activeLearner, learners, status } = useParentLearners();
  const [tab, setTab] = React.useState<Tab>("caregivers");
  const [grants, setGrants] = React.useState<AccessGrantSummary[]>([]);
  const [invitations, setInvitations] = React.useState<AccessInvitationSummary[]>([]);
  const [catalogue, setCatalogue] = React.useState<{
    permissions: PermissionCatalogueDef[];
    presets: PermissionPresetRow[];
  } | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [showInvite, setShowInvite] = React.useState<RelationshipKind | null>(null);
  const [inviteNotice, setInviteNotice] = React.useState<{
    kind: "success" | "warn";
    text: string;
  } | null>(null);

  const [loadFailed, setLoadFailed] = React.useState(false);
  const learnerId = activeLearner?.id;
  const memberFor = useMemberNames(learnerId);
  const [readiness, setReadiness] = React.useState<BaselineReadiness | null>(null);

  React.useEffect(() => {
    if (!learnerId) return;
    let cancelled = false;
    setReadiness(null);
    // GL-F10 family: a rejection here was an unhandled rejection. The
    // readiness chip is enrichment — a failed read leaves it unrendered,
    // which is honest — but the failure must not escape as an unhandled
    // promise, and `res` is not assumed to be non-null.
    void api.getBaselineReadiness(learnerId).then(
      (res) => {
        if (!cancelled && res?.status === "success" && res.data) setReadiness(res.data);
      },
      () => {
        // Nothing to show; the requirement chip simply does not render.
      },
    );
    return () => {
      cancelled = true;
    };
  }, [learnerId]);
  /**
   * The permission catalogue is fetched once and reused. Held in a REF as
   * well as state because `reload` must not depend on it: with `catalogue`
   * in the dependency list, the first load set it, which rebuilt `reload`,
   * which re-ran the mount effect and fetched the grants and invitations a
   * SECOND time on every mount.
   */
  const catalogueRef = React.useRef(catalogue);
  catalogueRef.current = catalogue;

  const reload = React.useCallback(async () => {
    if (!learnerId) return;
    setLoading(true);
    setLoadFailed(false);
    try {
      const cached = catalogueRef.current;
      const [g, inv, cat] = await Promise.all([
        listGrantsForLearner(learnerId),
        listInvitationsForLearner(learnerId),
        cached ? Promise.resolve(cached) : getCatalogue(),
      ]);
      setGrants(g.grants);
      setInvitations(inv.invitations);
      setCatalogue(cat);
    } catch {
      // A failed access-grant read must NOT render as "no team members" —
      // that masks an outage as an empty team.
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, [learnerId]);

  React.useEffect(() => {
    void reload();
  }, [reload]);

  if (status === "loading") return <Loading label={tc("states.loading")} card />;
  if (learners.length === 0) return <EmptyState title={t("noLearners")} body="" />;
  if (loadFailed) {
    return <ErrorState title={tc("states.errorTitle")} onRetry={() => void reload()} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />;
  }

  const learnerName = activeLearner ? activeLearner.firstName : tc("aLearner");

  const caregiverGrants = grants.filter((g) => g.relationship === "caregiver");
  const therapistGrants = grants.filter(
    (g) =>
      g.relationship === "district_therapist" || g.relationship === "parent_invited_therapist",
  );
  const pendingInvites = invitations.filter((i) => i.status === "PENDING");

  return (
    <MemberNamesContext.Provider value={memberFor}>
      <ReadinessContext.Provider value={{ readiness, learnerId: learnerId ?? null }}>
      {/* The learner's name, so a grant row's confirmation can say whose
          team someone is being removed from (F13). Already resolved above
          for the subtitle — published rather than re-derived. */}
      <LearnerNameContext.Provider value={learnerName}>
      <div>
      <h1 className="font-heading text-[28px] font-bold text-ink">{t("title")}</h1>
      <p className="mt-1 text-[14px] text-muted">{t("subtitle", { learner: learnerName })}</p>

      {inviteNotice && (
        <div
          role={inviteNotice.kind === "warn" ? "alert" : "status"}
          className={
            "mt-4 rounded-[11px] border px-3.5 py-2.5 text-[13px] font-bold " +
            (inviteNotice.kind === "warn"
              ? "border-amber-200 bg-amber-50 text-amber-800"
              : "border-emerald-200 bg-emerald-50 text-teal-700")
          }
        >
          {inviteNotice.text}
        </div>
      )}

      <div className="mt-5 flex gap-2 border-b border-default">
        {(["caregivers", "therapists", "invitations", "activity"] as Tab[]).map((id) => (
          <button
            key={id}
            type="button"
            className={
              "border-b-2 px-3 py-2 text-[13.5px] font-extrabold transition " +
              (tab === id
                ? "border-primary text-primary"
                : "border-transparent text-muted hover:text-ink")
            }
            onClick={() => setTab(id)}
          >
            {t(`tabs.${id}`)}
          </button>
        ))}
      </div>

      <div className="mt-5">
        {tab === "caregivers" && (
          <Section
            grants={caregiverGrants}
            label={t("empty.caregivers")}
            onInvite={() => setShowInvite("caregiver")}
            catalogue={catalogue}
            relationship="caregiver"
            reload={reload}
            loading={loading}
          />
        )}
        {tab === "therapists" && (
          <Section
            grants={therapistGrants}
            label={t("empty.therapists")}
            onInvite={() => setShowInvite("parent_invited_therapist")}
            catalogue={catalogue}
            relationship="parent_invited_therapist"
            reload={reload}
            loading={loading}
          />
        )}
        {tab === "invitations" && (
          <InvitationList
            invitations={pendingInvites}
            empty={t("empty.invitations")}
            loading={loading}
            onCancel={async (id) => {
              await cancelInvitation(id);
              await reload();
            }}
            onResend={async (id) => {
              await resendInvitation(id);
              await reload();
            }}
          />
        )}
        {tab === "activity" && <ActivityFeed grants={grants} />}
      </div>

      {showInvite && learnerId && catalogue && (
        <InviteDialog
          relationship={showInvite}
          learnerId={learnerId}
          catalogue={catalogue}
          onClose={() => setShowInvite(null)}
          onDone={async (delivery) => {
            setShowInvite(null);
            // Reflect the REAL email delivery outcome: the invitation row is
            // created either way, but a failed send must not read as "sent".
            setInviteNotice(
              delivery?.status === "failed"
                ? { kind: "warn", text: t("invite.deliveryWarn") }
                : { kind: "success", text: t("invite.success") },
            );
            await reload();
          }}
        />
      )}
      </div>
      </LearnerNameContext.Provider>
      </ReadinessContext.Provider>
    </MemberNamesContext.Provider>
  );
}

function Section({
  grants,
  label,
  onInvite,
  catalogue,
  relationship,
  reload,
  loading,
}: {
  grants: AccessGrantSummary[];
  label: string;
  onInvite: () => void;
  catalogue: { permissions: PermissionCatalogueDef[]; presets: PermissionPresetRow[] } | null;
  relationship: RelationshipKind;
  reload: () => Promise<void>;
  loading: boolean;
}) {
  const t = useTranslations("parent.team");
  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <div className="text-[12.5px] font-extrabold uppercase tracking-[0.08em] text-muted">
          {grants.length} {relationship.replace(/_/g, " ")}
        </div>
        <button
          type="button"
          className="inline-flex items-center gap-1.5 rounded-[10px] bg-primary px-3 py-1.5 text-[13px] font-extrabold text-white hover:bg-primary-dark"
          onClick={onInvite}
        >
          <UserPlus className="size-4" aria-hidden />
          {t("actions.invite")}
        </button>
      </div>
      {loading ? (
        <Loading label="…" card={false} />
      ) : grants.length === 0 ? (
        <EmptyState title={label} body="" />
      ) : (
        <ul className="space-y-3">
          {grants.map((g) => (
            <GrantRow key={g.id} grant={g} catalogue={catalogue} reload={reload} />
          ))}
        </ul>
      )}
    </div>
  );
}

function GrantRow({
  grant,
  catalogue,
  reload,
}: {
  grant: AccessGrantSummary;
  catalogue: { permissions: PermissionCatalogueDef[]; presets: PermissionPresetRow[] } | null;
  reload: () => Promise<void>;
}) {
  const t = useTranslations("parent.team");
  const tct = useTranslations("parent.careTeam");
  const member = React.useContext(MemberNamesContext)(grant.userId);
  // The SAME canonical requirement entry Hub A renders — read-only here, with
  // a link to the Readiness Center (the two hubs must never disagree).
  const { readiness, learnerId } = React.useContext(ReadinessContext);
  const reqInfo = entryForMember(readiness, grant.userId);
  const [editing, setEditing] = React.useState(false);
  const [selected, setSelected] = React.useState<string[]>(grant.permissions);
  const [saving, setSaving] = React.useState(false);
  /** Which status action is in flight — for rendering. */
  const [pending, setPending] = React.useState<GrantAction | null>(null);
  /**
   * The in-flight guard itself. A REF, not the state above: three clicks
   * dispatched in one React batch all observe the same pre-update `pending`,
   * so a state check alone lets a fast double-click fire the mutation twice.
   * D01: "Repeated clicks produce one effect."
   */
  const inFlight = React.useRef(false);
  /** The last failure, retryable in place. */
  const [failure, setFailure] = React.useState<{ action: GrantAction; message: string } | null>(null);
  const [confirmRevoke, setConfirmRevoke] = React.useState(false);
  /** Where focus returns after a dialog closes or an action settles. */
  const actionsRef = React.useRef<HTMLDivElement | null>(null);
  const learnerName = React.useContext(LearnerNameContext);

  const validKeys = (catalogue?.permissions ?? []).filter((p) =>
    p.validFor.includes(grant.relationship),
  );

  const memberName = member.name ?? member.email ?? t("memberUnnamed");

  /**
   * Run one status mutation with the full feedback contract:
   * one effect per click, a pending state, success only after the server
   * confirms and the reload lands, and a visible retryable error otherwise.
   */
  const runGrantAction = async (action: GrantAction) => {
    // Checked and set synchronously, so the second click in a batch sees it.
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(action);
    setFailure(null);
    try {
      if (action === "suspend") await suspendGrant(grant.id);
      else if (action === "restore") await restoreGrant(grant.id);
      else await revokeGrant(grant.id);
      // The server confirmed. The row is only redrawn from the RELOADED
      // list — never from an assumed local status — so what the parent sees
      // afterwards is what the server actually holds.
      await reload();
    } catch (err) {
      setFailure({
        action,
        message:
          err instanceof Error && err.message
            ? err.message
            : t(`actionFailed.${action}` as never),
      });
    } finally {
      inFlight.current = false;
      setPending(null);
      setConfirmRevoke(false);
      // Focus returns to this row's actions rather than to the top of the
      // page, so a keyboard or screen-reader user stays where they were.
      actionsRef.current?.focus();
    }
  };

  return (
    <li className="rounded-[14px] border border-default bg-card p-4">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-[13.5px] font-bold text-ink">{member.name ?? member.email ?? t("memberUnnamed")}</div>
          <div className="text-[12.5px] text-muted">
            {grant.relationship.replace(/_/g, " ")} · {grant.invitationSource.replace(/_/g, " ")}
          </div>
        </div>
        <span
          className={
            "rounded-full px-2 py-0.5 text-[11.5px] font-extrabold uppercase " +
            (grant.status === "ACCEPTED"
              ? "bg-emerald-50 text-emerald-700"
              : grant.status === "SUSPENDED"
                ? "bg-amber-50 text-amber-700"
                : "bg-rose-50 text-rose-700")
          }
        >
          {t(`states.${grant.status}` as any) || grant.status}
        </span>
      </div>

      {reqInfo && (
        <div className="mt-2.5 flex flex-wrap items-center gap-2.5 rounded-[12px] border border-default bg-surface/60 px-3 py-2.5">
          <RequirementChip entry={reqInfo.entry} required={reqInfo.required} />
          <EvidenceStateBadge entry={reqInfo.entry} />
          {learnerId && (
            <Link
              href={`/parent/learners/${encodeURIComponent(learnerId)}/readiness`}
              className="text-[12px] font-extrabold text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {tct("readinessLink")}
            </Link>
          )}
        </div>
      )}

      {/* tabIndex -1 so focus can be returned here after a dialog or an
          action settles, without adding a tab stop. */}
      <div ref={actionsRef} tabIndex={-1} className="mt-3 flex flex-wrap gap-2 outline-none">
        {grant.status === "ACCEPTED" && (
          <>
            <button
              type="button"
              className="min-h-[44px] rounded-[10px] border border-default bg-surface px-2.5 py-1 text-[12px] font-extrabold text-ink hover:bg-card focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary focus-visible:ring-offset-2"
              onClick={() => setEditing((v) => !v)}
            >
              {t("actions.editPermissions")}
            </button>
            <button
              type="button"
              disabled={pending !== null}
              aria-busy={pending === "suspend"}
              className="min-h-[44px] rounded-[10px] border border-amber-300 bg-amber-50 px-2.5 py-1 text-[12px] font-extrabold text-amber-800 hover:bg-amber-100 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary focus-visible:ring-offset-2"
              onClick={() => void runGrantAction("suspend")}
            >
              {pending === "suspend" ? t("actionPending.suspend") : t("actions.suspend")}
            </button>
          </>
        )}
        {grant.status === "SUSPENDED" && (
          <button
            type="button"
            disabled={pending !== null}
            aria-busy={pending === "restore"}
            className="min-h-[44px] rounded-[10px] border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[12px] font-extrabold text-emerald-800 hover:bg-emerald-100 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary focus-visible:ring-offset-2"
            onClick={() => void runGrantAction("restore")}
          >
            {pending === "restore" ? t("actionPending.restore") : t("actions.restore")}
          </button>
        )}
        {(grant.status === "ACCEPTED" || grant.status === "SUSPENDED") && (
          <button
            type="button"
            disabled={pending !== null}
            aria-busy={pending === "revoke"}
            className="min-h-[44px] rounded-[10px] border border-rose-300 bg-rose-50 px-2.5 py-1 text-[12px] font-extrabold text-rose-800 hover:bg-rose-100 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary focus-visible:ring-offset-2"
            onClick={() => setConfirmRevoke(true)}
          >
            {pending === "revoke" ? t("actionPending.revoke") : t("actions.revoke")}
          </button>
        )}
      </div>

      {/* Pending is stated, not implied by a disabled button alone. */}
      {pending !== null && (
        <p role="status" className="mt-2 text-[12.5px] font-bold text-muted">
          {t(`actionPending.${pending}` as never)} · {t("confirmingWithServer")}
        </p>
      )}

      {/* A failed mutation is VISIBLE and retryable in place. This is the
          F13 core: the old handlers had no catch at all, so a refused
          revoke left an unchanged row and said nothing. */}
      {failure !== null && (
        <div
          role="alert"
          className="mt-2 flex flex-wrap items-center gap-2.5 rounded-[12px] border border-rose-200 bg-rose-50 px-3 py-2.5"
        >
          <p className="flex-1 text-[12.5px] font-extrabold text-rose-800">
            {t(`actionFailed.${failure.action}` as never)} {failure.message}
          </p>
          <button
            type="button"
            disabled={pending !== null}
            className="min-h-[44px] rounded-[10px] bg-rose-700 px-3 py-1 text-[12px] font-extrabold text-white disabled:opacity-60 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-rose-400 focus-visible:ring-offset-2"
            onClick={() => void runGrantAction(failure.action)}
          >
            {t("actions.retry")}
          </button>
        </div>
      )}

      {/* Localized, and it names the person, the learner and the exact
          scope being withdrawn — the English window.confirm named none of
          the three. */}
      <ConfirmDialog
        open={confirmRevoke}
        loading={pending === "revoke"}
        onClose={() => {
          setConfirmRevoke(false);
          actionsRef.current?.focus();
        }}
        onConfirm={() => void runGrantAction("revoke")}
        title={t("revokeConfirm.title", { person: memberName, learner: learnerName })}
        body={t("revokeConfirm.body", {
          person: memberName,
          learner: learnerName,
          scope: scopeSummary(grant, t),
        })}
        confirmLabel={t("revokeConfirm.confirm", { person: memberName })}
        cancelLabel={t("revokeConfirm.cancel")}
        tone="danger"
      />

      {editing && (
        <div className="mt-3 border-t border-subtle pt-3">
          <ul className="grid grid-cols-1 gap-1.5 md:grid-cols-2">
            {validKeys.map((p) => (
              <li key={p.key} className="flex items-center gap-2 text-[12.5px] text-ink">
                <input
                  type="checkbox"
                  checked={selected.includes(p.key)}
                  onChange={(e) => {
                    setSelected((cur) =>
                      e.target.checked ? [...cur, p.key] : cur.filter((k) => k !== p.key),
                    );
                  }}
                />
                <span className="font-semibold">{p.key}</span>
                {p.sensitive && (
                  <span className="ml-1 rounded bg-rose-50 px-1.5 py-0.5 text-[10.5px] font-extrabold uppercase text-rose-700">
                    {p.sensitive}
                  </span>
                )}
              </li>
            ))}
          </ul>
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              disabled={saving}
              className="rounded-[10px] bg-primary px-3 py-1.5 text-[12.5px] font-extrabold text-white"
              onClick={async () => {
                setSaving(true);
                try {
                  await updateGrantPermissions(grant.id, selected);
                  await reload();
                  setEditing(false);
                } finally {
                  setSaving(false);
                }
              }}
            >
              {saving ? "Saving…" : "Save"}
            </button>
            <button
              type="button"
              className="rounded-[10px] border border-default bg-surface px-3 py-1.5 text-[12.5px] font-extrabold text-ink"
              onClick={() => {
                setSelected(grant.permissions);
                setEditing(false);
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </li>
  );
}

function InvitationList({
  invitations,
  empty,
  loading,
  onCancel,
  onResend,
}: {
  invitations: AccessInvitationSummary[];
  empty: string;
  loading: boolean;
  onCancel: (id: string) => Promise<void>;
  onResend: (id: string) => Promise<void>;
}) {
  const t = useTranslations("parent.team");
  if (loading) return <Loading label="…" card={false} />;
  if (invitations.length === 0) return <EmptyState title={empty} body="" />;
  return (
    <ul className="space-y-3">
      {invitations.map((inv) => (
        <li key={inv.id} className="rounded-[14px] border border-default bg-card p-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[13.5px] font-bold text-ink">{inv.recipientEmail}</div>
              <div className="text-[12.5px] text-muted">
                {inv.relationship.replace(/_/g, " ")} · expires{" "}
                {inv.expiresAt?.slice(0, 10) ?? "—"}
              </div>
            </div>
            <Clock className="size-4 text-muted" aria-hidden />
          </div>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              className="rounded-[10px] border border-default bg-surface px-2.5 py-1 text-[12px] font-extrabold text-ink"
              onClick={() => onResend(inv.id)}
            >
              {t("actions.resend")}
            </button>
            <button
              type="button"
              className="rounded-[10px] border border-rose-300 bg-rose-50 px-2.5 py-1 text-[12px] font-extrabold text-rose-800"
              onClick={() => onCancel(inv.id)}
            >
              {t("actions.cancel")}
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}

function ActivityFeed({ grants }: { grants: AccessGrantSummary[] }) {
  const t = useTranslations("parent.team");
  const memberFor = React.useContext(MemberNamesContext);
  // For now we surface the visible status of each grant; the
  // grant-history endpoint is exposed but a richer activity log is a
  // separate iteration once we wire in audit-event search.
  return (
    <ul className="space-y-2 text-[13px]">
      {grants.map((g) => (
        <li
          key={g.id}
          className="flex items-center gap-2 rounded-[10px] border border-default bg-card px-3 py-2"
        >
          {g.status === "ACCEPTED" ? (
            <CheckCircle2 className="size-4 text-emerald-600" aria-hidden />
          ) : g.status === "SUSPENDED" ? (
            <PauseCircle className="size-4 text-amber-600" aria-hidden />
          ) : (
            <ShieldOff className="size-4 text-rose-600" aria-hidden />
          )}
          <span className="font-semibold text-ink">{memberFor(g.userId).name ?? memberFor(g.userId).email ?? t("memberUnnamed")}</span>
          <span className="text-muted">
            {g.relationship.replace(/_/g, " ")} · {g.status}
          </span>
        </li>
      ))}
    </ul>
  );
}

function InviteDialog({
  relationship,
  learnerId,
  catalogue,
  onClose,
  onDone,
}: {
  relationship: RelationshipKind;
  learnerId: string;
  catalogue: { permissions: PermissionCatalogueDef[]; presets: PermissionPresetRow[] };
  onClose: () => void;
  onDone: (delivery?: InviteEmailDelivery) => Promise<void>;
}) {
  const t = useTranslations("parent.team");
  const presets = catalogue.presets.filter(
    (p) => p.relationship === relationship || p.relationship === "any",
  );
  const validKeys = catalogue.permissions.filter((p) => p.validFor.includes(relationship));
  const [email, setEmail] = React.useState("");
  const [preset, setPreset] = React.useState<string>(presets[0]?.key ?? "");
  const [customize, setCustomize] = React.useState(false);
  const [selected, setSelected] = React.useState<string[]>(
    catalogue.permissions
      .filter((p) => p.presets?.includes(presets[0]?.key as any))
      .map((p) => p.key),
  );
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    setSelected(
      catalogue.permissions
        .filter((p) => p.presets?.includes(preset as any))
        .map((p) => p.key),
    );
  }, [preset, catalogue.permissions]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-2xl rounded-[18px] bg-card p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-heading text-[20px] font-bold text-ink">
            {relationship === "caregiver" ? t("invite.caregiverTitle") : t("invite.therapistTitle")}
          </h2>
          <button
            type="button"
            className="rounded-full p-1 text-muted hover:bg-surface"
            onClick={onClose}
            aria-label="Close"
          >
            <X className="size-5" />
          </button>
        </div>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setSubmitting(true);
            setError(null);
            try {
              const created =
                relationship === "caregiver"
                  ? await inviteCaregiver(learnerId, {
                      email,
                      preset: preset || undefined,
                      permissions: customize ? selected : undefined,
                    })
                  : await inviteTherapist(learnerId, {
                      email,
                      source: "parent_invited",
                      preset: preset || undefined,
                      permissions: customize ? selected : undefined,
                    });
              await onDone(created.emailDelivery);
            } catch (err) {
              setError(t("invite.error"));
            } finally {
              setSubmitting(false);
            }
          }}
        >
          <label className="block text-[12.5px] font-extrabold uppercase tracking-[0.08em] text-muted">
            {t("invite.email")}
          </label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1.5 w-full rounded-[10px] border border-default bg-surface px-3 py-2 text-[14px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          />
          <label className="mt-4 block text-[12.5px] font-extrabold uppercase tracking-[0.08em] text-muted">
            {t("invite.preset")}
          </label>
          <select
            value={preset}
            onChange={(e) => setPreset(e.target.value)}
            className="mt-1.5 w-full rounded-[10px] border border-default bg-surface px-3 py-2 text-[14px]"
          >
            {presets.map((p) => (
              <option key={p.key} value={p.key}>
                {p.label}
              </option>
            ))}
          </select>
          <label className="mt-3 inline-flex items-center gap-2 text-[13px] text-ink">
            <input
              type="checkbox"
              checked={customize}
              onChange={(e) => setCustomize(e.target.checked)}
            />
            {t("invite.customize")}
          </label>
          {customize && (
            <ul className="mt-3 max-h-56 overflow-y-auto rounded-[10px] border border-default p-2 text-[12.5px]">
              {validKeys.map((p) => (
                <li key={p.key} className="flex items-center gap-2 py-0.5 text-ink">
                  <input
                    type="checkbox"
                    checked={selected.includes(p.key)}
                    onChange={(e) => {
                      setSelected((cur) =>
                        e.target.checked ? [...cur, p.key] : cur.filter((k) => k !== p.key),
                      );
                    }}
                  />
                  <span className="font-semibold">{p.key}</span>
                  {p.sensitive && (
                    <span className="ml-1 rounded bg-rose-50 px-1.5 py-0.5 text-[10.5px] font-extrabold uppercase text-rose-700">
                      {p.sensitive}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
          <div className="mt-4 rounded-[10px] border border-amber-200 bg-amber-50 p-3 text-[12.5px] text-amber-900">
            <div className="font-extrabold text-amber-900">{t("invite.consentTitle")}</div>
            <p className="mt-1">{t("invite.consentBody")}</p>
          </div>
          {error && <div className="mt-3 text-[12.5px] font-extrabold text-rose-700">{error}</div>}
          <div className="mt-5 flex items-center gap-2">
            <button
              type="submit"
              disabled={submitting}
              className="rounded-[10px] bg-primary px-4 py-2 text-[13px] font-extrabold text-white disabled:opacity-50"
            >
              {submitting ? t("invite.sending") : t("invite.send")}
            </button>
            <button
              type="button"
              className="rounded-[10px] border border-default bg-surface px-4 py-2 text-[13px] font-extrabold text-ink"
              onClick={onClose}
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
