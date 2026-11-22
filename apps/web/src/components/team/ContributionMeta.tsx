"use client";
import { useTranslations } from "next-intl";
import type { ContributionMemberWire } from "@/lib/api/wire/family";

/** Fixed-value fields the hub compares — the raw key is the fallback for
 *  anything else (forward-compatible with new conflict fields). */
const CONFLICT_FIELD_KEYS: Record<string, string> = {
  communicationMode: "conflicts.fieldLabels.communicationMode",
  deviceInteraction: "conflicts.fieldLabels.deviceInteraction",
  responseMethod: "conflicts.fieldLabels.responseMethod",
  attentionSpan: "conflicts.fieldLabels.attentionSpan",
  gradeLevel: "conflicts.fieldLabels.gradeLevel",
  subjectArea: "conflicts.fieldLabels.subjectArea",
  therapyDiscipline: "conflicts.fieldLabels.therapyDiscipline",
};

const ROLE_DISPLAY: Record<string, string> = {
  parent: "Parent",
  caregiver: "Caregiver",
  teacher: "Teacher",
  therapist: "Therapist",
};

function formatShortDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

/**
 * WS3 contribution metadata for one care-team member (team page): informant
 * conflicts, fields touched, retained-version count. Three honest states
 * stay distinct — `informantConflicts: null` = unavailable (pre-versioning
 * rows or fewer than two submitters), `[]` = compared, no disagreement,
 * non-empty = real conflicts. Values render only when the server marked the
 * submitter `sharedWithViewer`.
 */
export function ContributionMeta({ member }: { member: ContributionMemberWire }) {
  const t = useTranslations("team.hub");
  const fallbackDate =
    formatShortDate(member.lastContributionAt) ??
    formatShortDate(member.versions?.[member.versions.length - 1]?.createdAt);
  const memberRole = ROLE_DISPLAY[member.kind] ?? member.kind;

  return (
    <div className="mt-1.5 flex flex-col gap-1 text-xs text-muted" data-testid={`contribution-meta-${member.id}`}>
      {member.informantConflicts == null ? (
        <div>{t("conflicts.unavailable")}</div>
      ) : member.informantConflicts.length === 0 ? (
        <div>{t("conflicts.none")}</div>
      ) : (
        member.informantConflicts.map((c) => {
          const ext = c as typeof c & { status?: string; createdAt?: string; detectedAt?: string };
          const statusNorm = (ext.status ?? "pending").toLowerCase();
          const statusLabel = statusNorm === "resolved" ? "Resolved" : "Pending";
          const conflictDate = formatShortDate(ext.createdAt ?? ext.detectedAt) ?? fallbackDate;
          return (
            <div key={c.field} data-testid={`contribution-conflict-${c.field}`} data-conflict-status={statusNorm}>
              <span className="font-semibold text-ink-2">
                {t("conflicts.field", { field: CONFLICT_FIELD_KEYS[c.field] ? t(CONFLICT_FIELD_KEYS[c.field]) : c.field })}
              </span>
              {" · "}
              <span
                className={
                  statusNorm === "resolved"
                    ? "rounded bg-emerald-50 px-1.5 py-0.5 font-bold text-emerald-800"
                    : "rounded bg-amber-50 px-1.5 py-0.5 font-bold text-amber-900"
                }
              >
                {statusLabel}
              </span>
              {" · "}
              <span className="font-semibold text-ink-2">{memberRole}</span>
              {conflictDate ? <span> · {conflictDate}</span> : null}
              {" · "}
              {(c.submitters ?? []).map((s, i) => {
                const sExt = s as typeof s & { role?: string; sourceRole?: string; submittedAt?: string; createdAt?: string };
                const sRoleRaw = sExt.role ?? sExt.sourceRole;
                const sRole = sRoleRaw ? (ROLE_DISPLAY[sRoleRaw] ?? sRoleRaw) : null;
                const sDate = formatShortDate(sExt.submittedAt ?? sExt.createdAt);
                return (
                  <span key={i}>
                    {i > 0 ? " / " : ""}
                    {sRole ? `${sRole}: ` : ""}
                    {s.sharedWithViewer ? String(s.value ?? "") : t("conflicts.notShared")}
                    {sDate ? ` (${sDate})` : ""}
                  </span>
                );
              })}
            </div>
          );
        })
      )}
      {member.touchedFields == null ? null : (
        <div>{member.touchedFields.length > 0 ? t("fieldsTouched", { fields: member.touchedFields.join(", ") }) : t("fieldsTouchedNone")}</div>
      )}
      {(member.versions?.length ?? 0) > 0 && <div>{t("versions", { count: member.versions!.length })}</div>}
    </div>
  );
}
