"use client";

import { ParentPageSurface } from "@/components/parent/ParentPageSurface";
import { AdultWorkspaceEntry } from "@/components/adult-workspace/Entry";
import { useParams, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { GraduationCap, HeartHandshake, Brain, Check, LockKeyhole, UserCheck, Clock, Ban, X, Users, type LucideIcon } from "lucide-react";
import type { TeamMember, CollaborationSeatRole } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/time";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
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
  parent: { icon: Users, tint: "bg-action/5 text-action", badge: "border-action/20 bg-action/5 text-action" },
  teacher: { icon: GraduationCap, tint: "bg-teal-50 text-teal-700", badge: "border-teal-200 bg-teal-50 text-teal-700" },
  caregiver: { icon: HeartHandshake, tint: "bg-emerald-50 text-emerald-700", badge: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  therapist: { icon: Brain, tint: "bg-action/10 text-action", badge: "border-action/50 bg-action/10 text-action" },
};
const STAGE_META: Record<TeamMember["status"], { icon: LucideIcon; tint: string }> = {
  contributed: { icon: Check, tint: "bg-emerald-50 text-emerald-700" },
  accepted: { icon: UserCheck, tint: "bg-action/10 text-action" },
  invited: { icon: Clock, tint: "bg-amber-50 text-amber-700" },
  expired: { icon: Clock, tint: "bg-surface text-muted" },
  revoked: { icon: Ban, tint: "bg-surface text-muted" },
  declined: { icon: X, tint: "bg-orange-50 text-orange-700" },
};
const ACTIVE_STATUS: TeamMember["status"][] = ["invited", "accepted", "contributed"];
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
  const tr = useTranslations("team.roles");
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

  const list = team.data ?? [];

  return (
    <ParentPageSurface><div>
      <header className="mb-6 border-b border-default pb-5">
        <h1 className="font-heading text-3xl font-bold text-ink">{t("onTeam")}</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">{t("subtitle", { learner: name })}</p>
      </header>

      {/* per-role seat usage (canonical, server-authoritative) */}
      <div className="mb-4">
        <TeamSeatUsage entitlements={ent.data} onUpgrade={goUpgrade} />
      </div>

      <AdultWorkspaceEntry route={{ screen: "AC1", learnerId, subview: "team" }}>Choose this learner’s account to manage their team</AdultWorkspaceEntry>
      {/* team list */}
      <div className="mb-3.5 mt-7 flex items-center justify-between">
        <div className="font-heading  font-bold text-ink">{t("onTeam")}</div>
        {team.status === "success" && <span className="text-sm font-bold text-muted">{t("count", { count: list.filter((m) => isActiveStatus(m.status)).length })}</span>}
      </div>

      {team.status === "loading" && <Loading label={tc("states.loading")} />}
      {team.status === "error" && (
        <ErrorState title={t("errorTitle")} onRetry={team.reload} retryLabel={tc("actions.tryAgain")} />
      )}
      {team.status === "success" && list.length === 0 && (
        <div className="rounded-lg border border-dashed border-subtle bg-card px-5 py-10 text-center">
          <img src="/assets/cloud-coach/adult.svg" alt="" className="mx-auto mb-1.5 h-[110px] w-auto" aria-hidden />
          <div className="font-heading  font-bold text-ink">{t("emptyTitle")}</div>
          <p className="mt-1  text-muted">{t("emptyBody", { learner: name })}</p>
        </div>
      )}
      {team.status === "success" && list.length > 0 && (
        <p className="mb-3 rounded-card border border-subtle bg-slate-50 px-3 py-2  text-muted" role="note">
          <LockKeyhole className="mr-2 inline size-4" aria-hidden />{t("privacyRule")}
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
              <div key={m.id} className="flex min-w-0 flex-col gap-3 rounded-card border border-default bg-card p-[18px] shadow-none">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={cn("inline-flex items-center gap-1.5 rounded-sm border px-2.5 py-1  font-extrabold", roleMeta.badge)}>
                    <RoleIcon className="size-3.5" aria-hidden /> {tr(m.teamRole)}
                  </span>
                  {!hideLooseContributed && (
                    <span className={cn("inline-flex items-center gap-1.5 rounded-sm px-2.5 py-1  font-extrabold", stage.tint)}>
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
                  <div className="text-sm font-extrabold text-ink">{m.name}</div>
                  <div className="text-xs text-muted">{m.email}</div>
                  <div className="mt-1.5  text-muted">{stageLine}</div>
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
          <h2 className="font-heading text-lg font-bold text-ink">{tct("contributors.title")}</h2>
          <p className="mt-0.5 text-sm text-muted">{tct("contributors.subtitle", { learner: name })}</p>
          <ol className="mt-3 space-y-2.5">
            {contributorRows(readiness).map(({ entry, required }, i) => (
              <li
                key={entry.requirementId ?? `row-${i}`}
                className="flex flex-wrap items-center gap-3.5 rounded-lg border border-default bg-card p-4"
              >
                <div className="min-w-[160px] flex-1">
                  <div className="text-sm font-extrabold text-ink">
                    {KNOWN_EVIDENCE_TYPES.has(entry.evidenceType)
                      ? trd2(`evidenceTypes.${entry.evidenceType}`)
                      : entry.evidenceType}
                  </div>
                  <div className="text-xs text-muted">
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

    </div></ParentPageSurface>
  );
}
