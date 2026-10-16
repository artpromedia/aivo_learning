"use client";
import { useTranslations } from "next-intl";
import type { ContributionMemberWire } from "@/lib/api/wire/family";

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
  return (
    <div className="mt-1.5 flex flex-col gap-1 text-xs text-muted" data-testid={`contribution-meta-${member.id}`}>
      {member.informantConflicts == null ? (
        <div>{t("conflicts.unavailable")}</div>
      ) : member.informantConflicts.length === 0 ? (
        <div>{t("conflicts.none")}</div>
      ) : (
        member.informantConflicts.map((c) => (
          <div key={c.field}>
            <span className="font-semibold text-ink-2">{t("conflicts.field", { field: c.field })}</span>
            {" · "}
            {(c.submitters ?? []).map((s, i) => (
              <span key={i}>
                {i > 0 ? " / " : ""}
                {s.sharedWithViewer ? String(s.value ?? "") : t("conflicts.notShared")}
              </span>
            ))}
          </div>
        ))
      )}
      {member.touchedFields == null ? null : (
        <div>{member.touchedFields.length > 0 ? t("fieldsTouched", { fields: member.touchedFields.join(", ") }) : t("fieldsTouchedNone")}</div>
      )}
      {(member.versions?.length ?? 0) > 0 && <div>{t("versions", { count: member.versions!.length })}</div>}
    </div>
  );
}
