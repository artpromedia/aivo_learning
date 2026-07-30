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
 */
import * as React from "react";
import { useTranslations } from "next-intl";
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
    void api.getBaselineReadiness(learnerId).then((res) => {
      if (!cancelled && res.status === "success" && res.data) setReadiness(res.data);
    });
    return () => {
      cancelled = true;
    };
  }, [learnerId]);
  const reload = React.useCallback(async () => {
    if (!learnerId) return;
    setLoading(true);
    setLoadFailed(false);
    try {
      const [g, inv, cat] = await Promise.all([
        listGrantsForLearner(learnerId),
        listInvitationsForLearner(learnerId),
        catalogue ? Promise.resolve(catalogue) : getCatalogue(),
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
  }, [learnerId, catalogue]);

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

  const validKeys = (catalogue?.permissions ?? []).filter((p) =>
    p.validFor.includes(grant.relationship),
  );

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

      <div className="mt-3 flex flex-wrap gap-2">
        {grant.status === "ACCEPTED" && (
          <>
            <button
              type="button"
              className="rounded-[10px] border border-default bg-surface px-2.5 py-1 text-[12px] font-extrabold text-ink hover:bg-card"
              onClick={() => setEditing((v) => !v)}
            >
              {t("actions.editPermissions")}
            </button>
            <button
              type="button"
              className="rounded-[10px] border border-amber-300 bg-amber-50 px-2.5 py-1 text-[12px] font-extrabold text-amber-800 hover:bg-amber-100"
              onClick={async () => {
                await suspendGrant(grant.id);
                await reload();
              }}
            >
              {t("actions.suspend")}
            </button>
          </>
        )}
        {grant.status === "SUSPENDED" && (
          <button
            type="button"
            className="rounded-[10px] border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[12px] font-extrabold text-emerald-800 hover:bg-emerald-100"
            onClick={async () => {
              await restoreGrant(grant.id);
              await reload();
            }}
          >
            {t("actions.restore")}
          </button>
        )}
        {(grant.status === "ACCEPTED" || grant.status === "SUSPENDED") && (
          <button
            type="button"
            className="rounded-[10px] border border-rose-300 bg-rose-50 px-2.5 py-1 text-[12px] font-extrabold text-rose-800 hover:bg-rose-100"
            onClick={async () => {
              if (!window.confirm("End this access? The user will lose access immediately.")) return;
              await revokeGrant(grant.id);
              await reload();
            }}
          >
            {t("actions.revoke")}
          </button>
        )}
      </div>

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
