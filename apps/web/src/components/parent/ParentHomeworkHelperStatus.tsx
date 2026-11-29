"use client";

/**
 * E2E-02: on the parent's homework tab, what the Homework Helper cannot do
 * for this child right now, and what the parent can do about it.
 *
 * Reads GET /api/tutors/homework/parent/:parentId (api.listParentHomework),
 * whose `children[].helper` block tutor-svc fills from the same capability
 * check the child's screens use. Only what is switched off is listed; when
 * everything works, or an older service sends no helper block, nothing is
 * shown. Reason codes are never shown.
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Info } from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";

/** Where the parent turns on third-party AI for a child (AiProcessingConsentControl). */
export const PARENT_AI_CONSENT_HREF = "/parent/privacy/consent";

export function ParentHomeworkHelperStatus({
  parentId,
  learnerId,
  name,
}: {
  parentId: string | null;
  learnerId: string;
  name: string;
}) {
  const t = useTranslations("parent.learnerProfile.homework");
  const read = useResult(
    () => api.listParentHomework(parentId ?? ""),
    [parentId],
    { enabled: !!parentId, identity: parentId },
  );

  if (!parentId || read.status === "loading") return null;
  if (read.status === "error") {
    return (
      <p
        role="status"
        data-testid="parent-homework-helper-status-unavailable"
        className="mb-4 rounded-card border border-subtle bg-surface px-4 py-2.5 text-xs font-semibold text-muted-strong"
      >
        {t("helperStatusUnavailable")}
      </p>
    );
  }

  const helper = (read.data ?? []).find((child) => child.learnerId === learnerId)?.helper ?? null;
  if (!helper) return null;
  const photoOff = helper.photoReading !== "available";
  const chat = helper.helperChat?.state === "unavailable" ? helper.helperChat.nextStep : null;
  if (!photoOff && !chat) return null;

  return (
    <section
      aria-labelledby="parent-homework-helper-title"
      data-testid="parent-homework-helper-status"
      className="mb-4 rounded-card border border-amber-200 bg-amber-50 px-4 py-3"
    >
      <h2 id="parent-homework-helper-title" className="flex items-center gap-2 text-sm font-bold text-amber-950">
        <Info className="size-4 shrink-0" aria-hidden />
        {t("helperTitle")}
      </h2>
      <ul className="mt-2 flex flex-col gap-1.5 text-sm text-amber-950">
        {photoOff && <li data-testid="parent-homework-helper-photo">{t("helperPhotoOff", { name })}</li>}
        {chat === "ask_grown_up" && (
          <li data-testid="parent-homework-helper-chat" data-next-step={chat}>
            {t("helperChatNeedsPermission", { name })}{" "}
            <Link
              href={`${PARENT_AI_CONSENT_HREF}?learnerId=${encodeURIComponent(learnerId)}`}
              className="font-bold text-action underline"
            >
              {t("helperChatPrivacyLink")}
            </Link>
          </li>
        )}
        {chat === "keep_working" && (
          <li data-testid="parent-homework-helper-chat" data-next-step={chat}>
            {t("helperChatOff", { name })}
          </li>
        )}
        {chat === "try_again" && (
          <li data-testid="parent-homework-helper-chat" data-next-step={chat}>
            {t("helperChatUnchecked")}
          </li>
        )}
      </ul>
    </section>
  );
}
