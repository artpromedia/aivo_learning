import * as React from "react";
import { useTranslations } from "next-intl";
import { Lock } from "lucide-react";
import { PermissionDenied } from "@/components/states/PermissionDenied";

/**
 * The honest state every canonical screen renders while the tenant hasn't
 * cut over to `iep_canonical_cutover`. Named truthfully — this is neither an
 * error nor a permission failure, so it never claims either; the "unavailable
 * — never renders 0/blank" law from 05-states.md applies to features too.
 */
export function NotEnabledState({ backHref, backLabel }: { backHref?: string; backLabel?: string }) {
  const t = useTranslations("iep.canonical");
  const tc = useTranslations("common");
  return (
    <div className="mx-auto max-w-lg py-10" data-testid="iep-not-enabled">
      <PermissionDenied
        title={t("notEnabled.title")}
        body={t("notEnabled.body")}
        actionLabel={backHref ? (backLabel ?? tc("actions.back")) : undefined}
        actionHref={backHref}
        icon={<Lock className="size-7" aria-hidden />}
      />
    </div>
  );
}
