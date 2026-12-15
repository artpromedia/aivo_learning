"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { preparationInboxTarget } from "@aivo/prelearner";
import { ErrorState, isConnectionError } from "@/components/states/ErrorState";
import { useResult } from "@/lib/api/useResult";
import { listNotifications } from "@/lib/api";
import { errorMessageKey } from "@/lib/errors/presentation";

/** Existing recipient inbox; the private request itself resolves subject, role and current access. */
export function PreparationInvites({ learnerId }: { learnerId?: string } = {}) {
  const tEco = useTranslations("assessmentEcosystem");
  const tErrors = useTranslations("errors");
  const inbox = useResult(listNotifications, []);
  const title = tEco(learnerId ? "preparation.screens.LW2" : "preparation.screens.CO3");
  if (inbox.status === "error") {
    const code = inbox.error?.code;
    const reason = errorMessageKey(inbox.error);
    const body = isConnectionError(code)
      ? undefined
      : tErrors(reason === "signedOut" || reason === "denied" ? reason : "unavailable");
    return (
      <section aria-label={title}>
        <h2 className="text-lg font-bold text-ink">{title}</h2>
        <ErrorState
          variant={learnerId ? "learner" : "adult"}
          code={code}
          body={body}
          onRetry={inbox.reload}
        />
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
    <section aria-label={title}>
      <h2 className="text-lg font-bold text-ink">{title}</h2>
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
