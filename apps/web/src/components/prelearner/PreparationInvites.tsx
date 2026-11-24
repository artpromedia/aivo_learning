"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { preparationInboxTarget } from "@aivo/prelearner";
import { useResult } from "@/lib/api/useResult";
import { listNotifications } from "@/lib/api";

/** Existing recipient inbox; the private request itself resolves subject, role and current access. */
export function PreparationInvites({ learnerId }: { learnerId?: string } = {}) {
  const tEco = useTranslations("assessmentEcosystem");
  const inbox = useResult(listNotifications, []);
  if (learnerId && inbox.status === "error") return null;
  if (inbox.status === "error") {
    return (
      <section aria-label="Assessment requests">
        <p>Assessment requests could not be loaded.</p>
        <button type="button" onClick={inbox.reload}>
          Try again
        </button>
      </section>
    );
  }
  if (inbox.status !== "success") return null;
  const requests = (inbox.data ?? []).flatMap((row) => {
    const target = preparationInboxTarget(row.destination, learnerId);
    return target ? [{ ...target, id: row.id, at: row.at }] : [];
  });
  if (!requests.length) return null;
  return (
    <section aria-label={learnerId ? "My discovery" : "Assessment updates"}>
      <h2 className="text-lg font-bold text-ink">
        {learnerId ? "My discovery" : "Assessment updates"}
      </h2>
      <ul className="space-y-2">
        {requests.map((row) => (
          <li key={row.id}>
            <Link
              href={row.path}
              prefetch={false}
              className="font-semibold underline"
            >
              {tEco(row.labelKey)}
            </Link>{" "}
            <time dateTime={row.at}>
              {new Date(row.at).toLocaleDateString()}
            </time>
          </li>
        ))}
      </ul>
    </section>
  );
}
