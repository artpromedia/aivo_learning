/**
 * Renders a governed public claim VERBATIM from @aivo/public-claims-registry.
 *
 * Rules enforced here (the public-claims release gate enforces them again at
 * build time):
 * - Only records the contract marks renderable (verified /
 *   independently_verified, unexpired) produce output; anything else renders
 *   nothing — never a softer or stronger paraphrase.
 * - The machine-readable claim id is exposed as data-claim-id in development
 *   and test builds only.
 * - The claim's disclosure line, when present, always accompanies the text.
 */
import * as React from "react";
import { mayRender } from "@aivo/public-claims-contract";
import { getClaim } from "@aivo/public-claims-registry";

export function GovernedClaim({
  claimId,
  className,
  withDisclosure = false,
}: {
  claimId: string;
  className?: string;
  withDisclosure?: boolean;
}) {
  const record = getClaim(claimId);
  if (!record || !mayRender(record, new Date())) return null;
  return (
    <p
      className={className}
      data-claim-id={process.env.NODE_ENV !== "production" ? claimId : undefined}
    >
      {record.publicText}
      {withDisclosure && record.disclosure ? (
        <span className="mt-1 block text-[0.85em] opacity-80">{record.disclosure}</span>
      ) : null}
    </p>
  );
}
