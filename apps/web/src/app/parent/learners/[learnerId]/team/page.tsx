"use client";

import * as React from "react";
import { useParams, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import { GraduationCap, HeartHandshake, Brain, Send, Check, Bell, UserCheck, Clock, Ban, X, Users, type LucideIcon } from "lucide-react";
import type { TeamMember, CollaborationSeatRole } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/time";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { ConfirmDialog } from "@/components/states/ConfirmDialog";
import { TeamSeatUsage } from "@/components/parent/TeamSeatUsage";
import type { BaselineReadiness } from "@/lib/api";
import { contributorRows, entryForMember } from "@/lib/readiness/model";
import { mapContributorRow, memberStatusInputs } from "@/lib/journey/contributor-row";
import { conflictValues, type InformantConflictWire } from "@/lib/api/wire/family";
import { ContributorStatusPills } from "@/components/brain/state-kit";
import { ContributionMeta } from "@/components/team/ContributionMeta";
import { RequirementChip } from "@/components/parent/readiness/RequirementChip";
import { EvidenceStateBadge } from "@/components/parent/readiness/EvidenceStateBadge";
import { TwoSwitchesPanel } from "@/components/parent/readiness/TwoSwitchesPanel";

type TeamRole = "parent" | "teacher" | "caregiver" | "therapist";

const ROLE_META: Record<TeamRole, { icon: LucideIcon; tint: string; badge: string }> = {
  parent: { icon: Users, tint: "bg-violet-50 text-violet-700", badge: "border-violet-200 bg-violet-50 text-violet-700" },
  teacher: { icon: GraduationCap, tint: "bg-teal-50 text-teal-700", badge: "border-teal-200 bg-teal-50 text-teal-700" },
  caregiver: { icon: HeartHandshake, tint: "bg-emerald-50 text-emerald-700", badge: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  therapist: { icon: Brain, tint: "bg-primary/10 text-primary", badge: "border-primary-light/50 bg-primary/10 text-primary-dark" },
};
const STAGE_META: Record<TeamMember["status"], { icon: LucideIcon; tint: string }> = {
  contributed: { icon: Check, tint: "bg-emerald-50 text-emerald-700" },
  accepted: { icon: UserCheck, tint: "bg-primary/10 text-primary-dark" },
  invited: { icon: Clock, tint: "bg-amber-50 text-amber-700" },
  expired: { icon: Clock, tint: "bg-surface text-muted" },
  revoked: { icon: Ban, tint: "bg-surface text-muted" },
  declined: { icon: X, tint: "bg-orange-50 text-orange-700" },
};
const ACTIVE_STATUS: TeamMember["status"][] = ["invited", "accepted", "contributed"];

/** family-svc entitlement-envelope / policy codes for a care-team invite → recovery copy. */
const INVITE_DENIAL_KEY: Record<string, string> = {
  LEARNER_RELATIONSHIP_LIMIT_REACHED: "denySeatLimit",
  LEARNER_RELATIONSHIP_CONTRACT_LIMIT_REACHED: "denySeatLimit",
  "policy.denied_seat_limit": "denySeatLimit",
  LEARNER_RELATIONSHIP_ROLE_NOT_INCLUDED: "denyRoleNotIncluded",
  LEARNER_RELATIONSHIP_SUBSCRIPTION_INACTIVE: "denySubscriptionInactive",
  LEARNER_RELATIONSHIP_ORG_ASSIGNMENT_REQUIRED: "denyOrgAssignment",
  "scope.school_not_assigned": "denyNotAllowed",
  "scope.organization_mismatch": "denyNotAllowed",
};
const inviteDenialKey = (err: { code?: string; details?: unknown } | undefined): string | undefined => {
  const detail = (err?.details as { code?: unknown } | undefined)?.code;
  return (typeof detail === "string" ? INVITE_DENIAL_KEY[detail] : undefined) ?? (err?.code ? INVITE_DENIAL_KEY[err.code] : undefined);
};
const isActiveStatus = (s: TeamMember["status"]) => ACTIVE_STATUS.includes(s);

/** Evidence types with a parent.readiness.evidenceTypes.* label — anything newer renders raw (next-intl throws on unknown keys). */
const KNOWN_EVIDENCE_TYPES = new Set([
  "parent_assessment",
  "caregiver_assessment",
  "teacher_assessment",
  "therapist_assessment",
  "iep_document",
  "support_plan",
  "other_authorized_evidence",
]);

export default function TeamHubPage() {
  const { learnerId } = useParams<{ learnerId: string }>();
  const t = useTranslations("team.hub");
  const errorText = useErrorText();
  const ts = useTranslations("team.seats");
  const tr = useTranslations("team.roles");
  const trd = useTranslations("team.roleDesc");
  const tst = useTranslations("team.status");
  const tc = useTranslations("common");

  const tct = useTranslations("parent.careTeam");
  const trd2 = useTranslations("parent.readiness");

  const router = useRouter();
  const team = useResult(() => api.listTeamMembers(learnerId), [learnerId]);
  // WS3 contribution hub: retained-version metadata + informant conflicts,
  // keyed by member id. Absence (error/unconfigured) keeps every field
  // unavailable — never inferred here.
  const contrib = useResult(() => api.listContributions(learnerId), [learnerId]);
  const learner = useResult(() => api.getLearner(learnerId), [learnerId]);
  const ent = useResult(() => api.getTeamEntitlements(learnerId), [learnerId]);
  // Canonical baseline readiness (ADR 0014): the requirement column and the
  // evidence state on requirement rows come from HERE, never from the loose
  // "contributed" badge. Absence (error/unconfigured) hides the column
  // honestly rather than inventing a state.
  const readinessResult = useResult(() => api.getBaselineReadiness(learnerId), [learnerId]);
  const readiness: BaselineReadiness | null = readinessResult.data ?? null;
  const name = learner.data?.firstName ?? tc("aLearner");

  const goUpgrade = (recommendedPlanId: string | null, _role: CollaborationSeatRole) => {
    const plan = recommendedPlanId ?? "premium";
    router.push(`/parent/billing/upgrade?learnerId=${encodeURIComponent(learnerId)}&plan=${plan}`);
  };

  const [members, setMembers] = React.useState<TeamMember[] | null>(null);
  const [role, setRole] = React.useState<TeamRole>("teacher");
  const [email, setEmail] = React.useState("");
  const [sentMsg, setSentMsg] = React.useState<string | null>(null);
  const [sendErr, setSendErr] = React.useState<string | null>(null);
  const [sending, setSending] = React.useState(false);
  const [reminded, setReminded] = React.useState<Record<string, boolean>>({});
  const [removing, setRemoving] = React.useState<TeamMember | null>(null);

  // Server-confirmed seat snapshot for the selected role. We disable the invite
  // ONLY once we have it (§13: never render a dead Invite button before a
  // confirmed snapshot).
  const seat = ent.status === "success" ? (ent.data?.roles?.[role as CollaborationSeatRole] ?? null) : null;
  const seatBlocked = seat ? !seat.allowed : false;

  React.useEffect(() => {
    if (team.status === "success") setMembers(team.data ?? []);
  }, [team.status, team.data]);

  const send = async () => {
    if (sending) return;
    const addr = email.trim();
    if (!addr || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(addr)) {
      setSendErr(t("invalidEmail"));
      return;
    }
    setSendErr(null);
    setSentMsg(null);
    setSending(true);
    const res = await api.sendInvite({ learnerId, inviteeEmail: addr, role });
    setSending(false);
    if (res.status !== "success") {
      const denial = inviteDenialKey(res.error);
      setSendErr(denial ? t(denial) : errorText(res.error, tc("states.errorTitle")));
      // A denial may mean seat usage moved under us — re-read the snapshot.
      if (denial) ent.reload();
      return;
    }
    // The member list is re-read from the server — no client-made rows.
    team.reload();
    // The invite row is created either way; only the provider's answer may
    // say the email went out (failed → warn, pending/unknown → "queued").
    const delivery = res.data?.emailDelivery?.status;
    if (delivery === "failed") {
      setSendErr(t("deliveryWarnMsg", { email: addr }));
    } else if (delivery === "sent") {
      setSentMsg(t("sentMsg", { email: addr, role: tr(role).toLowerCase() }));
    } else {
      setSentMsg(t("queuedMsg", { email: addr, role: tr(role).toLowerCase() }));
    }
    setEmail("");
    // Refresh the server-authoritative seat snapshot so usage + gating update.
    ent.reload();
  };
  // Both actions confirm against the server before the UI claims anything —
  // a failed remind/revoke previously flipped the row anyway (fake success).
  const remind = async (m: TeamMember) => {
    const res = await api.remindTeamMember(learnerId, m.teamRole, m.id);
    if (res.status === "success") setReminded((r) => ({ ...r, [m.id]: true }));
    else setSendErr(t("deliveryWarnMsg", { email: m.email }));
  };
  const confirmRemove = async () => {
    if (!removing) return;
    const target = removing;
    const res = await api.revokeTeamMember(learnerId, target.teamRole, target.id);
    if (res.status === "success") {
      // Mark revoked (don't drop the row) so the parent sees a definitive state
      // and it stays consistent with what the server returns on reload.
      setMembers((m) => (m ?? []).map((x) => (x.id === target.id ? { ...x, status: "revoked" } : x)));
    } else {
      setSendErr(t("deliveryWarnMsg", { email: target.email }));
    }
    setRemoving(null);
  };

  // Guardian first — matching the design's role-card order on the
  // contributors step (guardian, teacher, caregiver, therapist).
  const roleOpts: TeamRole[] = ["parent", "teacher", "caregiver", "therapist"];
  const list = members ?? [];

  return (
    <div>
      <p className="mb-4 text-[14px] text-muted">{t("subtitle", { learner: name })}</p>

      {/* per-role seat usage (canonical, server-authoritative) */}
      <div className="mb-4">
        <TeamSeatUsage entitlements={ent.data} onUpgrade={goUpgrade} />
      </div>

      {/* invite card */}
      <div className="rounded-[20px] border border-default bg-card p-5 shadow-card sm:p-6">
        <div className="font-heading text-[17px] font-bold text-ink">{t("inviteTitle")}</div>
        <p className="mt-0.5 text-[13px] text-muted">{t("inviteSubtitle")}</p>

        <div className="mb-4 mt-3.5 text-[13px] font-extrabold text-ink-2">{t("theirRole")}</div>
        <div role="radiogroup" className="grid gap-2.5 sm:grid-cols-2">
          {roleOpts.map((r) => {
            const { icon: Icon, tint } = ROLE_META[r];
            const on = role === r;
            return (
              <button
                key={r}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setRole(r)}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-[14px] border-[1.5px] p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                  on ? "border-primary bg-primary/5" : "border-default bg-card hover:bg-surface",
                )}
              >
                <span className={cn("grid size-[34px] shrink-0 place-items-center rounded-[10px]", tint)}>
                  <Icon className="size-[18px]" aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block text-[13.5px] font-extrabold text-ink">{tr(r)}</span>
                  <span className="block text-[11.5px] text-muted-faint">{trd(r)}</span>
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-4 flex flex-wrap items-end gap-2.5">
          <div className="min-w-[240px] flex-1">
            <label htmlFor="invite-email" className="mb-1.5 block text-[13px] font-extrabold text-ink-2">
              {t("emailLabel")}
            </label>
            <input
              id="invite-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && send()}
              placeholder={t("emailPlaceholder")}
              className="h-12 w-full rounded-xl border border-subtle bg-card px-3.5 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary"
            />
          </div>
          <button
            type="button"
            onClick={send}
            disabled={sending || seatBlocked}
            className="inline-flex h-12 items-center gap-2 rounded-xl bg-gradient-primary px-[22px] font-heading text-[15px] font-semibold text-white shadow-purple disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            <Send className="size-[17px]" aria-hidden /> {t("send")}
          </button>
        </div>

        {/* Seat-blocked guidance — shown only after a server-confirmed snapshot
            (never a dead button without explanation). */}
        {seatBlocked && seat && (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-[11px] border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[13px] font-semibold text-amber-800">
            <span>{ts("full.title", { role: tr(role).toLowerCase() })}</span>
            {ent.data?.sponsorshipType !== "enterprise" && seat.recommendedPlanId && (
              <button
                type="button"
                onClick={() => goUpgrade(seat.recommendedPlanId, role)}
                className="rounded-[8px] bg-amber-600 px-2.5 py-1 text-[12px] font-extrabold text-white hover:bg-amber-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-700"
              >
                {ts("upgrade.cta")}
              </button>
            )}
            {ent.data?.sponsorshipType === "enterprise" && <span>{ts("enterprise.contactAdmin")}</span>}
          </div>
        )}

        {sentMsg && (
          <div className="mt-3 flex animate-slide-in-up items-center gap-2 rounded-[11px] border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-[13px] font-bold text-teal-700">
            <Check className="size-4" strokeWidth={2.4} aria-hidden /> {sentMsg}
          </div>
        )}
        {sendErr && (
          <div role="alert" className="mt-3 rounded-[11px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] font-bold text-red-700">
            {sendErr}
          </div>
        )}
      </div>

      {/* team list */}
      <div className="mb-3.5 mt-7 flex items-center justify-between">
        <div className="font-heading text-[18px] font-bold text-ink">{t("onTeam")}</div>
        {team.status === "success" && <span className="text-[13px] font-bold text-muted">{t("count", { count: list.filter((m) => isActiveStatus(m.status)).length })}</span>}
      </div>

      {team.status === "loading" && <Loading label={tc("states.loading")} />}
      {team.status === "error" && (
        <ErrorState title={t("errorTitle")} onRetry={team.reload} retryLabel={tc("actions.tryAgain")} />
      )}
      {team.status === "success" && list.length === 0 && (
        <div className="rounded-[18px] border border-dashed border-subtle bg-card px-5 py-10 text-center">
          <img src="/assets/cloud-coach.png" alt="" className="mx-auto mb-1.5 h-[110px] w-auto" aria-hidden />
          <div className="font-heading text-lg font-bold text-ink">{t("emptyTitle")}</div>
          <p className="mt-1 text-[13.5px] text-muted">{t("emptyBody", { learner: name })}</p>
        </div>
      )}
      {team.status === "success" && list.length > 0 && (
        <p className="mb-3 rounded-xl border border-subtle bg-slate-50 px-3 py-2 text-[12px] text-muted" role="note">
          🔒 {t("privacyRule")}
        </p>
      )}
      {team.status === "success" && list.length > 0 && (
        <div className="grid gap-3.5 sm:grid-cols-2">
          {list.map((m) => {
            const roleMeta = ROLE_META[m.teamRole as TeamRole];
            const RoleIcon = roleMeta.icon;
            const stage = STAGE_META[m.status];
            const StageIcon = stage.icon;
            // Canonical requirement join (G-01): a member with a baseline
            // requirement entry shows the CANONICAL evidence state; the loose
            // "contributed" badge stays only on non-requirement members (its
            // explicit "not requirement proof" semantics).
            const reqInfo = entryForMember(readiness, m.id);
            const cm = contrib.data?.get(m.id);
            const hideLooseContributed = reqInfo !== null && m.status === "contributed";
            const stageLine =
              m.status === "contributed"
                ? t("stageContributed", { date: m.contributedAt ? formatDate(m.contributedAt) : "" })
                : m.status === "accepted"
                  ? t("stageAccepted", { date: m.acceptedAt ? formatDate(m.acceptedAt) : "" })
                  : m.status === "expired"
                    ? t("stageExpired")
                    : m.status === "revoked"
                      ? t("stageRevoked")
                      : m.status === "declined"
                        ? t("stageDeclined")
                        : t("stageInvited");
            return (
              <div key={m.id} className="flex flex-col gap-3 rounded-[18px] border border-default bg-card p-[18px] shadow-card">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={cn("inline-flex items-center gap-1.5 rounded-pill border px-2.5 py-1 text-[11.5px] font-extrabold", roleMeta.badge)}>
                    <RoleIcon className="size-3.5" aria-hidden /> {tr(m.teamRole)}
                  </span>
                  {!hideLooseContributed && (
                    <span className={cn("inline-flex items-center gap-1.5 rounded-pill px-2.5 py-1 text-[11.5px] font-extrabold", stage.tint)}>
                      <StageIcon className="size-3.5" aria-hidden /> {tst(m.status)}
                    </span>
                  )}
                  {reqInfo && <RequirementChip entry={reqInfo.entry} required={reqInfo.required} />}
                  {/* R3: the five contributor-status fields as separate
                      pills — a field with no source renders no pill, and an
                      optional policy never blocks readiness. */}
                  <ContributorStatusPills
                    row={mapContributorRow({
                      ...memberStatusInputs(m.status),
                      required: reqInfo ? (reqInfo.required ? "required" : "optional") : null,
                      informantConflicts: cm?.informantConflicts?.map((c: InformantConflictWire) => ({ field: c.field, values: conflictValues(c) })) ?? null,
                      touchedFields: cm?.touchedFields ?? null,
                      ...(cm?.versions ? { versions: cm.versions } : {}),
                    })}
                  />
                </div>
                <div className="min-w-0">
                  <div className="text-[14.5px] font-extrabold text-ink">{m.name}</div>
                  <div className="text-[12.5px] text-muted-faint">{m.email}</div>
                  <div className="mt-1.5 text-xs text-muted">{stageLine}</div>
                  {reqInfo && (
                    <div className="mt-1.5">
                      <EvidenceStateBadge entry={reqInfo.entry} />
                    </div>
                  )}
                  {/* WS8 B: an OPTIONAL contributor who has not answered yet
                      never delays the learner's start — say so, not a warning. */}
                  {reqInfo && !reqInfo.required && m.status === "invited" && (
                    <div className="mt-1.5 text-xs text-muted">{t("didNotWait", { name })}</div>
                  )}
                  {/* WS3 retained versions + informant conflicts — three honest
                      states kept distinct: null = unavailable (pre-versioning
                      or <2 submitters), [] = authoritatively none, non-empty =
                      real data. Values render only when the server marked them
                      sharedWithViewer. */}
                  {cm && <ContributionMeta member={cm} />}
                </div>
                {reqInfo && readiness && (
                  <TwoSwitchesPanel
                    learnerId={learnerId}
                    learnerName={name}
                    entry={reqInfo.entry}
                    required={reqInfo.required}
                    readiness={readiness}
                    accessSummary={tst(m.status)}
                    onReadinessChanged={() => {
                      readinessResult.reload();
                    }}
                  />
                )}
                <div className="mt-auto flex gap-2 pt-0.5">
                  {(m.status === "invited" || m.status === "expired") && (
                    <button
                      type="button"
                      onClick={() => void remind(m)}
                      disabled={reminded[m.id]}
                      className="inline-flex items-center gap-1.5 rounded-[10px] border border-subtle bg-card px-3.5 py-2 text-[12.5px] font-extrabold text-muted-strong hover:bg-surface disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <Bell className="size-3.5" aria-hidden /> {reminded[m.id] ? t("reminded") : t("remind")}
                    </button>
                  )}
                  {isActiveStatus(m.status) && (
                    <button
                      type="button"
                      onClick={() => setRemoving(m)}
                      className="rounded-[10px] px-2.5 py-2 text-[12.5px] font-extrabold text-orange-600 hover:bg-orange-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      {t("remove")}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Assessment contributors (board 1b §2): the SAME requirement rows,
          instrument-first. Canonical readiness only — hidden entirely when the
          projection is unavailable (never an invented table). */}
      {readiness && contributorRows(readiness).length > 0 && (
        <section className="mt-8" aria-label={tct("contributors.title")}>
          <h2 className="font-heading text-[18px] font-bold text-ink">{tct("contributors.title")}</h2>
          <p className="mt-0.5 text-[13px] text-muted">{tct("contributors.subtitle", { learner: name })}</p>
          <ol className="mt-3 space-y-2.5">
            {contributorRows(readiness).map(({ entry, required }, i) => (
              <li
                key={entry.requirementId ?? `row-${i}`}
                className="flex flex-wrap items-center gap-3.5 rounded-[16px] border border-default bg-card p-4"
              >
                <div className="min-w-[160px] flex-1">
                  <div className="text-[13.5px] font-extrabold text-ink">
                    {KNOWN_EVIDENCE_TYPES.has(entry.evidenceType)
                      ? trd2(`evidenceTypes.${entry.evidenceType}`)
                      : entry.evidenceType}
                  </div>
                  <div className="text-[12px] text-muted-faint">
                    {entry.member
                      ? `${entry.member.displayName}${entry.member.discipline ? ` · ${entry.member.discipline}` : ""}`
                      : trd2("gates.unnamedMember")}
                  </div>
                  <div className="mt-1">
                    <EvidenceStateBadge entry={entry} />
                  </div>
                </div>
                <RequirementChip entry={entry} required={required} />
              </li>
            ))}
          </ol>
        </section>
      )}

      <ConfirmDialog
        open={removing !== null}
        onClose={() => setRemoving(null)}
        onConfirm={() => void confirmRemove()}
        title={removing ? t("removeTitle", { name: removing.name }) : ""}
        body={t("removeBody", { learner: name })}
        confirmLabel={t("removeConfirm")}
        cancelLabel={tc("actions.cancel")}
        tone="danger"
      />
    </div>
  );
}
