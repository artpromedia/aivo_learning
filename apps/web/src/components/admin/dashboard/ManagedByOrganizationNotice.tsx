/**
 * District/organization-managed lock state (SPEC §13). Renders an
 * inherited, LOCKED policy: lock glyph, "Managed by {organization}",
 * the inherited value, policy version + source timestamp, where it is
 * managed, and a contact line. NO editable controls; a "request an
 * exception" affordance appears ONLY when a real workflow exists
 * (`exceptionRequestable` — today always false, so no button renders).
 * A stale inherited policy must not appear current: when the policy
 * timestamp is absent, no timestamp renders at all.
 */
import Link from "next/link";
import { ArrowRight, LockKeyhole } from "lucide-react";
import { getTranslations, getFormatter } from "next-intl/server";
import type { InheritedPolicyView } from "@/lib/admin-dashboard/types";
import { ft, ftLabel } from "./intl";

export async function ManagedByOrganizationNotice({ policy }: { policy: InheritedPolicyView }) {
  const t = await getTranslations();
  const format = await getFormatter();
  return (
    <div className="rounded-card border border-default bg-surface p-4">
      <div className="flex flex-wrap items-center gap-2">
        <LockKeyhole className="size-4 text-ink" aria-hidden="true" />
        <span className="font-semibold text-ink">{ft(t, policy.label)}</span>
        <span className="rounded-full border border-default bg-card px-2 py-0.5 text-xs font-semibold text-muted">
          {t("admin.dashboard.managed.byOrg", { organization: policy.organizationName })}
        </span>
        {policy.policyVersion ? (
          <span className="text-xs text-muted">
            {t("admin.dashboard.managed.version", { version: policy.policyVersion })}
          </span>
        ) : null}
        {policy.sourceAsOf ? (
          <span className="text-xs text-muted">
            {t("admin.dashboard.managed.asOf", {
              date: format.dateTime(new Date(policy.sourceAsOf), { dateStyle: "medium" }),
            })}
          </span>
        ) : null}
      </div>
      <p className="mt-1 text-sm text-muted">
        {t("admin.dashboard.managed.inheritedValue")}{" "}
        <span className="font-semibold text-ink">{ftLabel(t, policy.value)}</span>
      </p>
      <p className="mt-1 text-sm text-muted">{t("admin.dashboard.managed.cannotChangeHere")}</p>
      <div className="mt-2 flex flex-wrap items-center gap-4 text-sm">
        <Link href={policy.href} className="inline-flex items-center gap-1 font-semibold text-ink hover:underline">
          {t("admin.dashboard.managed.whereManaged")} <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
        {policy.exceptionRequestable ? null : (
          <span className="text-muted">{t("admin.dashboard.managed.contactAdmin")}</span>
        )}
      </div>
    </div>
  );
}
