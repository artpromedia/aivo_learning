import * as React from "react";
import { Lock } from "lucide-react";
import { PermissionDenied } from "@/components/states/PermissionDenied";

/**
 * The honest state every canonical screen renders while the tenant hasn't
 * cut over to `iep_canonical_cutover`. Named truthfully — this is neither an
 * error nor a permission failure, so it never claims either; the "unavailable
 * — never renders 0/blank" law from 05-states.md applies to features too.
 */
export function NotEnabledState({ backHref, backLabel = "Back" }: { backHref?: string; backLabel?: string }) {
  return (
    <div className="mx-auto max-w-lg py-10">
      <PermissionDenied
        title="Canonical IEP plane not enabled"
        body="This district hasn't cut over to the canonical IEP service yet. Once a district administrator enables it, this screen will start reading from the governed IEP record."
        actionLabel={backHref ? backLabel : undefined}
        actionHref={backHref}
        icon={<Lock className="size-7" aria-hidden />}
      />
    </div>
  );
}
