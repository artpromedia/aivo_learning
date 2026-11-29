"use client";

/**
 * E2E-11: on a placement card nobody has answered, say which level lessons
 * use meanwhile, that it is provisional, what the card proposes, and where
 * the reminders stand. Rendered inside the parent's approval card
 * (RecommendationApprovalsCard). The mobile screen renders the same lines
 * from the same module (lib/placement/placement-in-use).
 *
 * Renders nothing when the payload carries no placement facts: an older
 * service, or a card that is not a placement. It never guesses a level.
 */
import { useTranslations } from "next-intl";
import { Info } from "lucide-react";
import { placementConsentFacts, placementNoticeLines, type PlacementNoticeLine } from "@/lib/placement/placement-in-use";

export function PlacementInUseNotice({ recommendation }: { recommendation: { id: string; placementConsent?: unknown } }) {
  const t = useTranslations("difficultyReview");
  const lines = placementNoticeLines(placementConsentFacts(recommendation));
  if (lines.length === 0) return null;
  // Dates are formatted by the message itself ({date, date, medium}) in the viewer's locale.
  const text = (line: PlacementNoticeLine) =>
    t(line.key, { ...(line.values ?? {}), ...(line.date ? { date: new Date(line.date) } : {}) });
  const [inUse, ...rest] = lines;
  return (
    <div
      role="note"
      data-testid="placement-in-use"
      data-recommendation-id={recommendation.id}
      className="mt-2 rounded-md border border-subtle bg-card px-3.5 py-2.5"
    >
      <p className="flex items-start gap-2 text-sm font-extrabold text-ink" data-testid="placement-in-use-level">
        <Info className="mt-0.5 size-[15px] shrink-0 text-primary" aria-hidden />
        <span>{text(inUse!)}</span>
      </p>
      <ul className="mt-1 space-y-0.5 ps-[23px] text-sm leading-relaxed text-muted-strong">
        {rest.map((line) => (
          <li key={line.id} data-testid={`placement-in-use-${line.id}`}>
            {text(line)}
          </li>
        ))}
      </ul>
    </div>
  );
}
